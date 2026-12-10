import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface ApiReqLike {
  method?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (chunk: Buffer | string) => void) => void;
}

interface ApiResLike {
  status(code: number): ApiResLike;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
  end?: () => void;
}

type DeviceType = 'mobile' | 'tablet' | 'desktop';
type OsFamily = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Linux' | 'Lainnya';
type AppMode = 'pwa' | 'browser';

interface StoredEvent {
  id: string;
  visitorId: string;
  sessionId: string;
  path: string;
  pageLabel: string;
  dateKey: string;
  hour: number;
  deviceType: DeviceType;
  osFamily: OsFamily;
  appMode: AppMode;
  referrerHost: string;
  city: string;
  isNewVisitor: boolean;
  createdAtMs: number;
  durationSec?: number;
}

export interface CommunityStatsPayload {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
  quranDone: number;
  quranActive: number;
  quranMaxSec: number;
}

const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbxTlMxFDb1mbgW8BLBqv930J8AeDKLwqSjDorE2Thx1ZiabXAzf7BSxmY_gl8CSjY3d/exec';
const ALLOWED_GAS_HOSTS = new Set(['script.google.com', 'script.googleusercontent.com']);
const ALLOWED_DEVICES = new Set<DeviceType>(['mobile', 'tablet', 'desktop']);
const ALLOWED_OS = new Set<OsFamily>(['Android', 'iOS', 'Windows', 'macOS', 'Linux', 'Lainnya']);
const ALLOWED_MODES = new Set<AppMode>(['pwa', 'browser']);

const DZIKIR_INTERNAL_PREFIX = '/_dzikir/';
const DZIKIR_PAGI_PATHS = new Set(['/dzikir/pagi', '/dzikir/pagi/video']);
const DZIKIR_PETANG_PATHS = new Set(['/dzikir/petang', '/dzikir/petang/video']);
const PAGI_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}pagi-done`;
const PETANG_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}petang-done`;
const QURAN_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}quran-done`;
const MISYKAT_SNAPSHOT_PATH = `${DZIKIR_INTERNAL_PREFIX}misykat-snapshot`;

const ACTIVE_WINDOW_MS = 180_000;
const MIN_READ_COMPLETE_SEC = 120;
const MIN_QURAN_COMPLETE_SEC = 120;
const COMMUNITY_CACHE_TTL_MS = 5_000;
const MISYKAT_COMMUNITY_URL = 'https://misykat.org/api/v1/dzikir/community';
const MISYKAT_CACHE_TTL_MS = 60_000;
const MISYKAT_STALE_FALLBACK_MS = 5 * 60_000;
const RECENT_DONE_TTL_MS = 30 * 60 * 1000;
const REDIS_STORE_KEY = 'dzikir_owner_analytics_v1';

function isQuranReaderPath(rawPath: string): boolean {
  return rawPath.startsWith('/alquran/') && rawPath.length > '/alquran/'.length;
}

function isExcludedSourceHost(rawHost: string, includeLocal: boolean): boolean {
  const host = rawHost.trim().toLowerCase().split(':')[0] ?? '';
  if (!host) return false;
  if (
    host === 'aistudio.google.com' ||
    host.endsWith('.aistudio.google.com') ||
    host === 'makersuite.google.com' ||
    host === 'vercel.com' ||
    host.endsWith('.vercel.com') ||
    host.endsWith('.run.app')
  ) {
    return true;
  }
  if (includeLocal && (host === 'localhost' || host === '127.0.0.1' || host === '::1')) {
    return true;
  }
  return false;
}

function extractHeaderHost(rawHeader: string | string[] | undefined): string {
  const val = Array.isArray(rawHeader) ? (rawHeader[0] ?? '') : (rawHeader ?? '');
  if (!val) return '';
  try {
    return new URL(val).hostname;
  } catch {
    return '';
  }
}

function isNonProdCommunityWrite(req: ApiReqLike): boolean {
  if (cleanEnvVal(process.env.VERCEL_ENV) === 'preview') return true;
  const originHost = extractHeaderHost(req.headers?.origin ?? req.headers?.Origin);
  if (isExcludedSourceHost(originHost, true)) return true;
  const refererHost = extractHeaderHost(req.headers?.referer ?? req.headers?.Referer);
  if (isExcludedSourceHost(refererHost, true)) return true;
  return false;
}

export interface ExternalMisykatStats {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
}

export const ZERO_MISYKAT_STATS: ExternalMisykatStats = {
  pagiDone: 0,
  petangDone: 0,
  activePagi: 0,
  activePetang: 0,
};

let eventsCache: { fetchedAtMs: number; events: StoredEvent[] } | null = null;
let misykatCache: { fetchedAtMs: number; dateKey: string; data: ExternalMisykatStats } | null =
  null;
let inflightMisykat: Promise<ExternalMisykatStats> | null = null;
const recentDoneOverlay = new Map<string, StoredEvent>();
const recordedDzikirDoneKeys = new Set<string>();
const MISYKAT_SNAPSHOT_MIN_INTERVAL_MS = 120_000;
const persistedMisykatSnapshot = new Map<
  string,
  { pagiDone: number; petangDone: number; writtenAtMs: number }
>();

function cleanEnvVal(val: string | undefined): string {
  if (!val) return '';
  return val.trim().replace(/^["'](.*)["']$/, '$1').trim();
}

function getGasConfig(): { url: string; secret: string } | null {
  const rawUrl = cleanEnvVal(process.env.GAS_WEBAPP_URL) || DEFAULT_GAS_WEBAPP_URL;
  const secret = cleanEnvVal(process.env.GAS_API_SECRET);
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_GAS_HOSTS.has(parsed.hostname)) {
      return null;
    }
    return { url: parsed.toString(), secret };
  } catch {
    return null;
  }
}

function getRedisCredentials(): { url: string; token: string } | null {
  const url = cleanEnvVal(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
  const token = cleanEnvVal(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
  if (url && token) return { url: url.replace(/\/+$/, ''), token };
  return null;
}

function isVercelRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NOW_REGION ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function getLocalStorePath(): string {
  if (isVercelRuntime()) return '/tmp/dzikir-analytics-store.json';
  return path.join(path.resolve(process.cwd(), '.data'), 'visitor-analytics.json');
}

function readParam(val: unknown): string {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return '';
}

async function readBodyObject(req: ApiReqLike): Promise<Record<string, unknown>> {
  let raw = req.body;
  if (raw === undefined && typeof req.on === 'function') {
    raw = await new Promise<string>((resolve) => {
      const chunks: string[] = [];
      req.on?.('data', (chunk) => {
        chunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'));
      });
      req.on?.('end', () => resolve(chunks.join('')));
      setTimeout(() => resolve(chunks.join('')), 2000);
    });
  }
  if (!raw) return {};
  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

async function callGasWebApp(
  cfg: { url: string; secret: string },
  op: 'readDashboard' | 'recordHit',
  payload: Record<string, unknown>
): Promise<{ ok?: boolean; events?: unknown[]; error?: string }> {
  const bodyObj: Record<string, unknown> = { op, ...payload };
  if (cfg.secret) bodyObj.secret = cfg.secret;

  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
    redirect: 'follow',
    signal: AbortSignal.timeout(9000),
  });

  const text = (await resp.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('GAS_HTML_RESPONSE');
  }
  const parsed = JSON.parse(text) as { ok?: boolean; events?: unknown[]; error?: string };
  if (!resp.ok || parsed.ok === false) {
    throw new Error(parsed.error || `GAS HTTP ${resp.status}`);
  }
  return parsed;
}

function normalizeEvents(rawEvents: unknown[]): StoredEvent[] {
  const out: StoredEvent[] = [];
  for (const item of rawEvents) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.visitorId !== 'string') continue;
    out.push({
      id: r.id,
      visitorId: r.visitorId,
      sessionId: typeof r.sessionId === 'string' ? r.sessionId : r.visitorId,
      path: typeof r.path === 'string' ? r.path : '/',
      pageLabel: typeof r.pageLabel === 'string' ? r.pageLabel : 'Halaman',
      dateKey: typeof r.dateKey === 'string' ? r.dateKey : '',
      hour: typeof r.hour === 'number' ? r.hour : Number(r.hour || 0),
      deviceType: ALLOWED_DEVICES.has(r.deviceType as DeviceType)
        ? (r.deviceType as DeviceType)
        : 'mobile',
      osFamily: ALLOWED_OS.has(r.osFamily as OsFamily) ? (r.osFamily as OsFamily) : 'Lainnya',
      appMode: ALLOWED_MODES.has(r.appMode as AppMode) ? (r.appMode as AppMode) : 'browser',
      referrerHost: typeof r.referrerHost === 'string' ? r.referrerHost : 'direct',
      city: typeof r.city === 'string' ? r.city : '',
      isNewVisitor: Boolean(r.isNewVisitor),
      createdAtMs:
        typeof r.createdAtMs === 'number' ? r.createdAtMs : Number(r.createdAtMs || Date.now()),
      durationSec: Math.max(0, Math.round(Number(r.durationSec ?? 0)) || 0),
    });
  }
  return out;
}

async function loadEvents(): Promise<StoredEvent[]> {
  const now = Date.now();
  let baseEvents: StoredEvent[] = [];

  if (eventsCache && now - eventsCache.fetchedAtMs < COMMUNITY_CACHE_TTL_MS) {
    baseEvents = eventsCache.events;
  } else {
    const gasCfg = getGasConfig();
    if (gasCfg) {
      const payload = await callGasWebApp(gasCfg, 'readDashboard', { limit: 2000 });
      baseEvents = normalizeEvents(Array.isArray(payload.events) ? payload.events : []);
    } else {
      const redis = getRedisCredentials();
      if (redis) {
        const resp = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_STORE_KEY)}`, {
          headers: { Authorization: `Bearer ${redis.token}` },
          signal: AbortSignal.timeout(4000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as { result?: string | null };
          if (typeof json.result === 'string' && json.result.length > 0) {
            const parsed = JSON.parse(json.result) as { events?: unknown[] };
            baseEvents = normalizeEvents(Array.isArray(parsed.events) ? parsed.events : []);
          }
        }
      } else {
        const filePath = getLocalStorePath();
        if (fs.existsSync(filePath)) {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { events?: unknown[] };
          baseEvents = normalizeEvents(Array.isArray(parsed.events) ? parsed.events : []);
        }
      }
    }
    eventsCache = { fetchedAtMs: now, events: baseEvents };
  }

  const cutoff = now - RECENT_DONE_TTL_MS;
  const merged = new Map<string, StoredEvent>();
  for (const [key, ev] of recentDoneOverlay.entries()) {
    if (ev.createdAtMs < cutoff) {
      recentDoneOverlay.delete(key);
    } else {
      merged.set(ev.id, ev);
    }
  }
  for (const ev of baseEvents) {
    if (!merged.has(ev.id)) merged.set(ev.id, ev);
  }
  return Array.from(merged.values());
}

async function recordDzikirDone(input: {
  kind: 'pagi' | 'petang' | 'quran';
  dateKey: string;
  visitorId: string;
  sessionId: string;
  deviceType: DeviceType;
  osFamily: OsFamily;
  appMode: AppMode;
}): Promise<void> {
  const targetPath =
    input.kind === 'pagi'
      ? PAGI_DONE_PATH
      : input.kind === 'petang'
        ? PETANG_DONE_PATH
        : QURAN_DONE_PATH;
  const dedupKey = `${input.dateKey}:${input.kind}:${input.visitorId}`;

  if (recordedDzikirDoneKeys.has(dedupKey)) return;

  try {
    const existing = await loadEvents();
    const alreadyExists = existing.some(
      (ev) =>
        ev.dateKey === input.dateKey &&
        ev.path === targetPath &&
        ev.visitorId === input.visitorId
    );
    if (alreadyExists) {
      recordedDzikirDoneKeys.add(dedupKey);
      return;
    }
  } catch {
    // proceed to write
  }

  const now = new Date();
  const ev: StoredEvent = {
    id: `dz_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`,
    visitorId: input.visitorId,
    sessionId: input.sessionId,
    path: targetPath,
    pageLabel:
      input.kind === 'pagi'
        ? 'Selesai Dzikir Pagi'
        : input.kind === 'petang'
          ? 'Selesai Dzikir Petang'
          : 'Selesai Tilawah Al-Qur’an',
    dateKey: input.dateKey,
    hour: now.getHours(),
    deviceType: input.deviceType,
    osFamily: input.osFamily,
    appMode: input.appMode,
    referrerHost: 'internal',
    city: '',
    isNewVisitor: false,
    createdAtMs: Date.now(),
    durationSec: 0,
  };

  const gasCfg = getGasConfig();
  if (gasCfg) {
    await callGasWebApp(gasCfg, 'recordHit', { event: ev });
  } else {
    const redis = getRedisCredentials();
    if (redis) {
      const resp = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_STORE_KEY)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(4000),
      });
      const json = resp.ok ? ((await resp.json()) as { result?: string | null }) : {};
      const store =
        typeof json.result === 'string' && json.result.length > 0
          ? (JSON.parse(json.result) as { totalHits?: number; events?: unknown[] })
          : { version: 1, totalHits: 0, excludeOwnerVisits: true, auth: null, sessionSecret: null, events: [] };
      const next = {
        ...store,
        totalHits: (Number(store.totalHits) || 0) + 1,
        events: [ev, ...(Array.isArray(store.events) ? store.events : [])].slice(0, 2000),
      };
      await fetch(redis.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redis.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(['SET', REDIS_STORE_KEY, JSON.stringify(next)]),
        signal: AbortSignal.timeout(4000),
      });
    } else {
      const filePath = getLocalStorePath();
      const store = fs.existsSync(filePath)
        ? (JSON.parse(fs.readFileSync(filePath, 'utf8')) as { totalHits?: number; events?: unknown[] })
        : { version: 1, totalHits: 0, excludeOwnerVisits: true, auth: null, sessionSecret: null, events: [] };
      const next = {
        ...store,
        totalHits: (Number(store.totalHits) || 0) + 1,
        events: [ev, ...(Array.isArray(store.events) ? store.events : [])].slice(0, 2000),
      };
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(next), 'utf8');
    }
  }

  recordedDzikirDoneKeys.add(dedupKey);
  recentDoneOverlay.set(dedupKey, ev);
  eventsCache = null;
}

function formatMisykatSnapshotLabel(pagiDone: number, petangDone: number): string {
  return `Misykat p=${Math.max(0, Math.round(pagiDone))} t=${Math.max(0, Math.round(petangDone))}`;
}

function parseMisykatSnapshotLabel(label: string): { pagiDone: number; petangDone: number } | null {
  const m = /^Misykat\s+p=(\d+)\s+t=(\d+)$/i.exec(label.trim());
  if (!m) return null;
  return {
    pagiDone: Math.max(0, Number(m[1]) || 0),
    petangDone: Math.max(0, Number(m[2]) || 0),
  };
}

function getSavedMisykatForDate(
  events: StoredEvent[],
  dateKey: string
): { pagiDone: number; petangDone: number } {
  let pagiDone = 0;
  let petangDone = 0;
  for (const ev of events) {
    if (!ev || ev.path !== MISYKAT_SNAPSHOT_PATH) continue;
    const evDk = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)
      ? ev.dateKey
      : getJakartaDateKey(new Date(ev.createdAtMs || Date.now()));
    if (evDk !== dateKey) continue;
    const parsed = parseMisykatSnapshotLabel(ev.pageLabel || '');
    if (!parsed) continue;
    if (parsed.pagiDone > pagiDone) pagiDone = parsed.pagiDone;
    if (parsed.petangDone > petangDone) petangDone = parsed.petangDone;
  }
  return { pagiDone, petangDone };
}

function getJakartaHour(date: Date = new Date()): number {
  try {
    const h = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        hour: 'numeric',
        hour12: false,
      }).format(date)
    );
    return Number.isFinite(h) ? h % 24 : date.getHours();
  } catch {
    return date.getHours();
  }
}

async function persistMisykatSnapshotIfNeeded(
  targetDateKey: string,
  misykatStats: ExternalMisykatStats,
  existingEvents: StoredEvent[]
): Promise<void> {
  if (targetDateKey !== getJakartaDateKey()) return;
  if (misykatStats.pagiDone <= 0 && misykatStats.petangDone <= 0) return;

  const fromEvents = getSavedMisykatForDate(existingEvents, targetDateKey);
  const fromMem = persistedMisykatSnapshot.get(targetDateKey);
  const knownPagi = Math.max(fromEvents.pagiDone, fromMem?.pagiDone ?? 0);
  const knownPetang = Math.max(fromEvents.petangDone, fromMem?.petangDone ?? 0);

  if (misykatStats.pagiDone <= knownPagi && misykatStats.petangDone <= knownPetang) {
    if (
      fromEvents.pagiDone > (fromMem?.pagiDone ?? -1) ||
      fromEvents.petangDone > (fromMem?.petangDone ?? -1)
    ) {
      persistedMisykatSnapshot.set(targetDateKey, {
        pagiDone: knownPagi,
        petangDone: knownPetang,
        writtenAtMs: fromMem?.writtenAtMs ?? 0,
      });
    }
    return;
  }

  const nowMs = Date.now();
  if (
    (knownPagi > 0 || knownPetang > 0) &&
    fromMem &&
    fromMem.writtenAtMs > 0 &&
    nowMs - fromMem.writtenAtMs < MISYKAT_SNAPSHOT_MIN_INTERVAL_MS
  ) {
    return;
  }

  const nextPagi = Math.max(knownPagi, misykatStats.pagiDone);
  const nextPetang = Math.max(knownPetang, misykatStats.petangDone);
  persistedMisykatSnapshot.set(targetDateKey, {
    pagiDone: nextPagi,
    petangDone: nextPetang,
    writtenAtMs: nowMs,
  });

  const now = new Date();
  const ev: StoredEvent = {
    id: `mz_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`,
    visitorId: 'misykat_sync',
    sessionId: 'misykat_sync',
    path: MISYKAT_SNAPSHOT_PATH,
    pageLabel: formatMisykatSnapshotLabel(nextPagi, nextPetang),
    dateKey: targetDateKey,
    hour: getJakartaHour(now),
    deviceType: 'desktop',
    osFamily: 'Lainnya',
    appMode: 'browser',
    referrerHost: 'internal',
    city: '',
    isNewVisitor: false,
    createdAtMs: nowMs,
    durationSec: 0,
  };

  try {
    const gasCfg = getGasConfig();
    if (gasCfg) {
      await callGasWebApp(gasCfg, 'recordHit', { event: ev });
    } else {
      const redis = getRedisCredentials();
      if (redis) {
        const resp = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_STORE_KEY)}`, {
          headers: { Authorization: `Bearer ${redis.token}` },
          signal: AbortSignal.timeout(4000),
        });
        const json = resp.ok ? ((await resp.json()) as { result?: string | null }) : {};
        const store =
          typeof json.result === 'string' && json.result.length > 0
            ? (JSON.parse(json.result) as { totalHits?: number; events?: unknown[] })
            : {
                version: 1,
                totalHits: 0,
                excludeOwnerVisits: true,
                auth: null,
                sessionSecret: null,
                events: [],
              };
        const next = {
          ...store,
          totalHits: (Number(store.totalHits) || 0) + 1,
          events: [ev, ...(Array.isArray(store.events) ? store.events : [])].slice(0, 2000),
        };
        await fetch(redis.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${redis.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(['SET', REDIS_STORE_KEY, JSON.stringify(next)]),
          signal: AbortSignal.timeout(4000),
        });
      } else {
        const filePath = getLocalStorePath();
        const store = fs.existsSync(filePath)
          ? (JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
              totalHits?: number;
              events?: unknown[];
            })
          : {
              version: 1,
              totalHits: 0,
              excludeOwnerVisits: true,
              auth: null,
              sessionSecret: null,
              events: [],
            };
        const next = {
          ...store,
          totalHits: (Number(store.totalHits) || 0) + 1,
          events: [ev, ...(Array.isArray(store.events) ? store.events : [])].slice(0, 2000),
        };
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(next), 'utf8');
      }
    }
    recentDoneOverlay.set(`misykat:${targetDateKey}:${ev.id}`, ev);
    eventsCache = null;
  } catch {
    persistedMisykatSnapshot.set(targetDateKey, {
      pagiDone: knownPagi,
      petangDone: knownPetang,
      writtenAtMs: 0,
    });
  }
}

export function getJakartaDateKey(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function toSafeCount(val: unknown): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

export async function fetchMisykatCommunityStats(
  targetDateKey: string
): Promise<ExternalMisykatStats> {
  const todayJakarta = getJakartaDateKey();
  if (targetDateKey !== todayJakarta) {
    return ZERO_MISYKAT_STATS;
  }

  const now = Date.now();
  if (
    misykatCache &&
    misykatCache.dateKey === targetDateKey &&
    now - misykatCache.fetchedAtMs < MISYKAT_CACHE_TTL_MS
  ) {
    return misykatCache.data;
  }

  if (inflightMisykat) {
    return inflightMisykat;
  }

  inflightMisykat = (async () => {
    try {
      const resp = await fetch(
        `${MISYKAT_COMMUNITY_URL}?dateKey=${encodeURIComponent(targetDateKey)}`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (!resp.ok) {
        throw new Error(`Misykat HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        success?: boolean;
        data?: Record<string, unknown>;
      };
      if (!json?.success || !json.data || typeof json.data !== 'object') {
        throw new Error('Misykat payload invalid');
      }
      const data: ExternalMisykatStats = {
        pagiDone: toSafeCount(json.data.pagiDone),
        petangDone: toSafeCount(json.data.petangDone),
        activePagi: toSafeCount(json.data.activePagi),
        activePetang: toSafeCount(json.data.activePetang),
      };
      misykatCache = { fetchedAtMs: Date.now(), dateKey: targetDateKey, data };
      return data;
    } catch {
      if (
        misykatCache &&
        misykatCache.dateKey === targetDateKey &&
        Date.now() - misykatCache.fetchedAtMs < MISYKAT_STALE_FALLBACK_MS
      ) {
        return misykatCache.data;
      }
      return ZERO_MISYKAT_STATS;
    } finally {
      inflightMisykat = null;
    }
  })();

  return inflightMisykat;
}

function combineCommunityStats(
  localStats: CommunityStatsPayload,
  misykatStats: ExternalMisykatStats
): CommunityStatsPayload {
  return {
    ...localStats,
    pagiDone: localStats.pagiDone + misykatStats.pagiDone,
    petangDone: localStats.petangDone + misykatStats.petangDone,
    activePagi: localStats.activePagi + misykatStats.activePagi,
    activePetang: localStats.activePetang + misykatStats.activePetang,
  };
}

export function computeCommunityStats(
  events: StoredEvent[],
  targetDateKey: string,
  nowMs = Date.now()
): CommunityStatsPayload {
  const explicitPagiDoneSet = new Set<string>();
  const explicitPetangDoneSet = new Set<string>();
  const explicitQuranDoneSet = new Set<string>();
  const pagiSecByVisitor = new Map<string, number>();
  const petangSecByVisitor = new Map<string, number>();
  const quranSecByVisitor = new Map<string, number>();
  const latestRealByVisitor = new Map<string, StoredEvent>();

  const excludedSessionIds = new Set<string>();
  for (const ev of events) {
    if (ev && ev.sessionId && isExcludedSourceHost(ev.referrerHost || '', true)) {
      excludedSessionIds.add(ev.sessionId);
    }
  }

  for (const ev of events) {
    if (!ev || !ev.visitorId) continue;
    if (
      isExcludedSourceHost(ev.referrerHost || '', true) ||
      (ev.sessionId && excludedSessionIds.has(ev.sessionId))
    ) {
      continue;
    }
    const evDateKey = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)
      ? ev.dateKey
      : getJakartaDateKey(new Date(ev.createdAtMs || nowMs));
    const durSec = Math.max(0, Number(ev.durationSec ?? 0) || 0);

    if (evDateKey === targetDateKey) {
      if (ev.path === PAGI_DONE_PATH) {
        explicitPagiDoneSet.add(ev.visitorId);
      } else if (ev.path === PETANG_DONE_PATH) {
        explicitPetangDoneSet.add(ev.visitorId);
      } else if (ev.path === QURAN_DONE_PATH) {
        explicitQuranDoneSet.add(ev.visitorId);
      } else if (DZIKIR_PAGI_PATHS.has(ev.path)) {
        pagiSecByVisitor.set(ev.visitorId, (pagiSecByVisitor.get(ev.visitorId) ?? 0) + durSec);
      } else if (DZIKIR_PETANG_PATHS.has(ev.path)) {
        petangSecByVisitor.set(ev.visitorId, (petangSecByVisitor.get(ev.visitorId) ?? 0) + durSec);
      } else if (isQuranReaderPath(ev.path)) {
        quranSecByVisitor.set(ev.visitorId, (quranSecByVisitor.get(ev.visitorId) ?? 0) + durSec);
      }
    }

    if (!ev.path.startsWith(DZIKIR_INTERNAL_PREFIX)) {
      const prev = latestRealByVisitor.get(ev.visitorId);
      if (!prev || ev.createdAtMs > prev.createdAtMs) {
        latestRealByVisitor.set(ev.visitorId, ev);
      }
    }
  }

  const readPagiSet = new Set<string>();
  for (const [vid, totalSec] of pagiSecByVisitor.entries()) {
    if (totalSec >= MIN_READ_COMPLETE_SEC) {
      readPagiSet.add(vid);
    }
  }

  const readPetangSet = new Set<string>();
  for (const [vid, totalSec] of petangSecByVisitor.entries()) {
    if (totalSec >= MIN_READ_COMPLETE_SEC) {
      readPetangSet.add(vid);
    }
  }

  const quranDoneSet = new Set<string>(explicitQuranDoneSet);
  let quranMaxSec = 0;
  for (const [vid, totalSec] of quranSecByVisitor.entries()) {
    if (totalSec > quranMaxSec) {
      quranMaxSec = totalSec;
    }
    if (totalSec >= MIN_QURAN_COMPLETE_SEC) {
      quranDoneSet.add(vid);
    }
  }
  if (explicitQuranDoneSet.size > 0 && quranMaxSec < MIN_QURAN_COMPLETE_SEC) {
    quranMaxSec = MIN_QURAN_COMPLETE_SEC;
  }

  const activePagiSet = new Set<string>();
  const activePetangSet = new Set<string>();
  const activeQuranSet = new Set<string>();

  for (const [visitorId, latestEv] of latestRealByVisitor.entries()) {
    const durationMs = Math.max(0, Number(latestEv.durationSec ?? 0) || 0) * 1000;
    const lastActiveMs = latestEv.createdAtMs + durationMs;
    if (nowMs - lastActiveMs <= ACTIVE_WINDOW_MS && lastActiveMs <= nowMs + 60_000) {
      if (DZIKIR_PAGI_PATHS.has(latestEv.path) && !explicitPagiDoneSet.has(visitorId)) {
        activePagiSet.add(visitorId);
      } else if (DZIKIR_PETANG_PATHS.has(latestEv.path) && !explicitPetangDoneSet.has(visitorId)) {
        activePetangSet.add(visitorId);
      } else if (isQuranReaderPath(latestEv.path)) {
        activeQuranSet.add(visitorId);
      }
    }
  }

  const pagiDoneSet = new Set(explicitPagiDoneSet);
  for (const vid of readPagiSet) {
    if (!activePagiSet.has(vid)) pagiDoneSet.add(vid);
  }

  const petangDoneSet = new Set(explicitPetangDoneSet);
  for (const vid of readPetangSet) {
    if (!activePetangSet.has(vid)) petangDoneSet.add(vid);
  }

  return {
    pagiDone: pagiDoneSet.size,
    petangDone: petangDoneSet.size,
    activePagi: activePagiSet.size,
    activePetang: activePetangSet.size,
    quranDone: quranDoneSet.size,
    quranActive: activeQuranSet.size,
    quranMaxSec,
  };
}

export default async function handler(req: ApiReqLike, res: ApiResLike): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  const method = (req.method ?? 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }

  if (method === 'POST') {
    try {
      const body = await readBodyObject(req);
      const kind =
        body.kind === 'pagi' || body.kind === 'petang' || body.kind === 'quran'
          ? body.kind
          : null;
      const dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
      const visitorId = typeof body.visitorId === 'string' ? body.visitorId.trim() : '';
      const rawSession = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

      if (
        !kind ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
        !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)
      ) {
        res.status(400).json({ success: false, error: 'Payload dzikir komunitas tidak valid.' });
        return;
      }

      const sessionId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawSession) ? rawSession : visitorId;
      const deviceType: DeviceType = ALLOWED_DEVICES.has(body.deviceType as DeviceType)
        ? (body.deviceType as DeviceType)
        : 'mobile';
      const osFamily: OsFamily = ALLOWED_OS.has(body.osFamily as OsFamily)
        ? (body.osFamily as OsFamily)
        : 'Lainnya';
      const appMode: AppMode = ALLOWED_MODES.has(body.appMode as AppMode)
        ? (body.appMode as AppMode)
        : 'browser';

      if (!isNonProdCommunityWrite(req)) {
        await recordDzikirDone({
          kind,
          dateKey,
          visitorId,
          sessionId,
          deviceType,
          osFamily,
          appMode,
        });
      }

      const [events, misykatStats] = await Promise.all([
        loadEvents(),
        fetchMisykatCommunityStats(dateKey),
      ]);
      if (!isNonProdCommunityWrite(req)) {
        await persistMisykatSnapshotIfNeeded(dateKey, misykatStats, events);
      }
      const stats = combineCommunityStats(computeCommunityStats(events, dateKey), misykatStats);
      res.status(200).json({ success: true, data: stats });
      return;
    } catch {
      res.status(200).json({
        success: false,
        data: {
          pagiDone: 0,
          petangDone: 0,
          activePagi: 0,
          activePetang: 0,
          quranDone: 0,
          quranActive: 0,
          quranMaxSec: 0,
        },
      });
      return;
    }
  }

  if (method === 'GET') {
    const rawDateKey = readParam(req.query?.dateKey).trim();
    const targetDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)
      ? rawDateKey
      : getJakartaDateKey();

    try {
      const [events, misykatStats] = await Promise.all([
        loadEvents(),
        fetchMisykatCommunityStats(targetDateKey),
      ]);
      if (!isNonProdCommunityWrite(req)) {
        await persistMisykatSnapshotIfNeeded(targetDateKey, misykatStats, events);
      }
      const stats = combineCommunityStats(
        computeCommunityStats(events, targetDateKey),
        misykatStats
      );
      res.status(200).json({ success: true, data: stats });
    } catch {
      const fallbackMisykat = await fetchMisykatCommunityStats(targetDateKey).catch(
        () => ZERO_MISYKAT_STATS
      );
      res.status(200).json({
        success: true,
        data: {
          pagiDone: fallbackMisykat.pagiDone,
          petangDone: fallbackMisykat.petangDone,
          activePagi: fallbackMisykat.activePagi,
          activePetang: fallbackMisykat.activePetang,
          quranDone: 0,
          quranActive: 0,
          quranMaxSec: 0,
        },
      });
    }
    return;
  }

  res.status(405).json({ success: false, error: 'Method not allowed' });
}
