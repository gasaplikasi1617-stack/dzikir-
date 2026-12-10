import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface ApiReqLike {
  method?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (chunk: Buffer | string) => void) => void;
}

export interface ApiResLike {
  status(code: number): ApiResLike;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
  end?: () => void;
}

export type DeviceType = 'mobile' | 'tablet' | 'desktop';
export type OsFamily = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Linux' | 'Lainnya';
export type AppMode = 'pwa' | 'browser';
export type StorageMode = 'apps-script' | 'redis' | 'disk' | 'vercel-tmp';

export interface StoredVisitEvent {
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

interface StoredOwnerAuth {
  salt: string;
  hash: string;
  updatedAtMs: number;
}

interface AnalyticsStoreData {
  version: 1;
  totalHits: number;
  excludeOwnerVisits: boolean;
  auth: StoredOwnerAuth | null;
  sessionSecret: string | null;
  events: StoredVisitEvent[];
}

interface GasConfig {
  url: string;
  secret: string;
}

interface GasResponsePayload {
  ok?: boolean;
  error?: string;
  totalHits?: number;
  config?: {
    totalHits?: number;
    excludeOwnerVisits?: boolean;
    authSalt?: string | null;
    authHash?: string | null;
    sessionSecret?: string | null;
    updatedAtMs?: number;
  };
  events?: unknown[];
}

const MAX_EVENTS = 2000;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const REDIS_STORE_KEY = 'dzikir_owner_analytics_v1';
const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbxTlMxFDb1mbgW8BLBqv930J8AeDKLwqSjDorE2Thx1ZiabXAzf7BSxmY_gl8CSjY3d/exec';
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

const DZIKIR_INTERNAL_PREFIX = '/_dzikir/';
const DZIKIR_PAGI_PATHS = new Set(['/dzikir/pagi', '/dzikir/pagi/video']);
const DZIKIR_PETANG_PATHS = new Set(['/dzikir/petang', '/dzikir/petang/video']);
const PAGI_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}pagi-done`;
const PETANG_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}petang-done`;
const QURAN_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}quran-done`;
const MISYKAT_SNAPSHOT_PATH = `${DZIKIR_INTERNAL_PREFIX}misykat-snapshot`;
const PRACTICE_ACTIVE_WINDOW_MS = 180_000;
const MIN_PRACTICE_COMPLETE_SEC = 120;
const MISYKAT_COMMUNITY_URL = 'https://misykat.org/api/v1/dzikir/community';
const MISYKAT_CACHE_TTL_MS = 60_000;
const MISYKAT_STALE_FALLBACK_MS = 5 * 60_000;

interface ExternalMisykatStats {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
}

interface PracticeStatsPayload {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
  quranDone: number;
  quranActive: number;
  quranMaxSec: number;
}

const ZERO_MISYKAT_STATS: ExternalMisykatStats = {
  pagiDone: 0,
  petangDone: 0,
  activePagi: 0,
  activePetang: 0,
};

let misykatCache: { fetchedAtMs: number; dateKey: string; data: ExternalMisykatStats } | null =
  null;
let inflightMisykat: Promise<ExternalMisykatStats> | null = null;
const persistedMisykatSnapshot = new Map<
  string,
  { pagiDone: number; petangDone: number; writtenAtMs: number }
>();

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

function extractMisykatHistory(
  events: StoredVisitEvent[]
): Record<string, { pagiDone: number; petangDone: number }> {
  const out: Record<string, { pagiDone: number; petangDone: number }> = {};
  for (const ev of events) {
    if (!ev || ev.path !== MISYKAT_SNAPSHOT_PATH) continue;
    const dk = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)
      ? ev.dateKey
      : getJakartaDateKey(new Date(ev.createdAtMs || Date.now()));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) continue;
    const parsed = parseMisykatSnapshotLabel(ev.pageLabel || '');
    if (!parsed) continue;
    const prev = out[dk];
    out[dk] = {
      pagiDone: Math.max(prev?.pagiDone ?? 0, parsed.pagiDone),
      petangDone: Math.max(prev?.petangDone ?? 0, parsed.petangDone),
    };
  }
  return out;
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

function isQuranReaderPath(rawPath: string): boolean {
  return rawPath.startsWith('/alquran/') && rawPath.length > '/alquran/'.length;
}

function getJakartaDateKey(date: Date = new Date()): string {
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

async function fetchMisykatCommunityStats(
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

function computeCommunityStats(
  events: StoredVisitEvent[],
  targetDateKey: string,
  nowMs = Date.now()
): PracticeStatsPayload {
  const explicitPagiDoneSet = new Set<string>();
  const explicitPetangDoneSet = new Set<string>();
  const explicitQuranDoneSet = new Set<string>();
  const pagiSecByVisitor = new Map<string, number>();
  const petangSecByVisitor = new Map<string, number>();
  const quranSecByVisitor = new Map<string, number>();
  const latestRealByVisitor = new Map<string, StoredVisitEvent>();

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
    if (totalSec >= MIN_PRACTICE_COMPLETE_SEC) readPagiSet.add(vid);
  }
  const readPetangSet = new Set<string>();
  for (const [vid, totalSec] of petangSecByVisitor.entries()) {
    if (totalSec >= MIN_PRACTICE_COMPLETE_SEC) readPetangSet.add(vid);
  }

  const quranDoneSet = new Set<string>(explicitQuranDoneSet);
  let quranMaxSec = 0;
  for (const [vid, totalSec] of quranSecByVisitor.entries()) {
    if (totalSec > quranMaxSec) quranMaxSec = totalSec;
    if (totalSec >= MIN_PRACTICE_COMPLETE_SEC) quranDoneSet.add(vid);
  }
  if (explicitQuranDoneSet.size > 0 && quranMaxSec < MIN_PRACTICE_COMPLETE_SEC) {
    quranMaxSec = MIN_PRACTICE_COMPLETE_SEC;
  }

  const activePagiSet = new Set<string>();
  const activePetangSet = new Set<string>();
  const activeQuranSet = new Set<string>();

  for (const [visitorId, latestEv] of latestRealByVisitor.entries()) {
    const durationMs = Math.max(0, Number(latestEv.durationSec ?? 0) || 0) * 1000;
    const lastActiveMs = latestEv.createdAtMs + durationMs;
    if (nowMs - lastActiveMs <= PRACTICE_ACTIVE_WINDOW_MS && lastActiveMs <= nowMs + 60_000) {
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

function isNonProdIntakeRequest(req: ApiReqLike, referrerHost: string): boolean {
  if (cleanEnvVal(process.env.VERCEL_ENV) === 'preview') return true;
  if (isExcludedSourceHost(referrerHost, true)) return true;
  const originHost = extractHeaderHost(req.headers?.origin ?? req.headers?.Origin);
  if (isExcludedSourceHost(originHost, true)) return true;
  const refererHeaderHost = extractHeaderHost(req.headers?.referer ?? req.headers?.Referer);
  if (isExcludedSourceHost(refererHeaderHost, true)) return true;
  return false;
}

const ALLOWED_DEVICES = new Set<DeviceType>(['mobile', 'tablet', 'desktop']);
const ALLOWED_OS = new Set<OsFamily>(['Android', 'iOS', 'Windows', 'macOS', 'Linux', 'Lainnya']);
const ALLOWED_MODES = new Set<AppMode>(['pwa', 'browser']);
const ALLOWED_GAS_HOSTS = new Set<string>(['script.google.com', 'script.googleusercontent.com']);

function createEmptyStore(): AnalyticsStoreData {
  return {
    version: 1,
    totalHits: 0,
    excludeOwnerVisits: true,
    auth: null,
    sessionSecret: null,
    events: [],
  };
}

let memoryStore: AnalyticsStoreData | null = null;
const visitDurationOverlay = new Map<string, number>();
const visitCityOverlay = new Map<string, string>();

function rememberVisitDuration(visitId: string, durationSec: number): void {
  const prev = visitDurationOverlay.get(visitId) ?? 0;
  if (durationSec > prev) {
    visitDurationOverlay.set(visitId, durationSec);
  }
  if (visitDurationOverlay.size > 4000) {
    const oldestKey = visitDurationOverlay.keys().next().value;
    if (oldestKey) visitDurationOverlay.delete(oldestKey);
  }
}

function rememberVisitCity(visitId: string, city: string): void {
  const cleaned = city.trim().slice(0, 64);
  if (!cleaned) return;
  visitCityOverlay.set(visitId, cleaned);
  if (visitCityOverlay.size > 4000) {
    const oldestKey = visitCityOverlay.keys().next().value;
    if (oldestKey) visitCityOverlay.delete(oldestKey);
  }
}

const GEO_CITY_MAP: Record<string, string> = {
  'south jakarta': 'Jaksel',
  'jakarta selatan': 'Jaksel',
  'central jakarta': 'Jakpus',
  'jakarta pusat': 'Jakpus',
  'west jakarta': 'Jakbar',
  'jakarta barat': 'Jakbar',
  'east jakarta': 'Jaktim',
  'jakarta timur': 'Jaktim',
  'north jakarta': 'Jakut',
  'jakarta utara': 'Jakut',
  'south tangerang': 'Tangsel',
  'tangerang selatan': 'Tangsel',
  'special capital region of jakarta': 'Jakarta',
  'daerah khusus ibukota jakarta': 'Jakarta',
  'dki jakarta': 'Jakarta',
  'special region of yogyakarta': 'Yogya',
  'daerah istimewa yogyakarta': 'Yogya',
  'yogyakarta': 'Yogya',
  'di yogyakarta': 'Yogya',
  'banda aceh': 'B. Aceh',
  'bandar lampung': 'B. Lampung',
  'balikpapan': 'Bpn',
  'banjarmasin': 'Bjm',
  'pekanbaru': 'Pku',
  'palembang': 'Plg',
  'tasikmalaya': 'Tasik',
  'purwokerto': 'Pwt',
  'tanjung pinang': 'Tj. Pinang',
  'pangkal pinang': 'P. Pinang',
};

function normalizeCityLabel(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^(unknown|null|undefined|n\/a|-)$/i.test(cleaned)) return '';
  const mapped = GEO_CITY_MAP[cleaned.toLowerCase()];
  if (mapped) return mapped;
  return cleaned.slice(0, 64);
}

function extractGeoCityFromHeaders(req: ApiReqLike): string {
  const candidates = [
    req.headers?.['x-vercel-ip-city'],
    req.headers?.['X-Vercel-IP-City'],
    req.headers?.['cf-ipcity'],
    req.headers?.['x-geo-city'],
  ];
  for (const rawHeader of candidates) {
    const rawVal = Array.isArray(rawHeader) ? (rawHeader[0] ?? '') : (rawHeader ?? '');
    if (!rawVal) continue;
    let decoded = rawVal;
    try {
      decoded = decodeURIComponent(rawVal);
    } catch {
      decoded = rawVal;
    }
    const normalized = normalizeCityLabel(decoded);
    if (normalized) return normalized;
  }
  return '';
}

function isVercelRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NOW_REGION ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function cleanEnvVal(val: string | undefined): string {
  if (!val) return '';
  return val.trim().replace(/^["'](.*)["']$/, '$1').trim();
}

function validateGasUrl(rawUrl: string): { validUrl: string | null; issue: string | null } {
  if (!rawUrl) return { validUrl: null, issue: null };
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return {
        validUrl: null,
        issue: 'GAS_WEBAPP_URL harus menggunakan HTTPS (https://script.google.com/macros/s/.../exec).',
      };
    }
    if (!ALLOWED_GAS_HOSTS.has(parsed.hostname)) {
      return {
        validUrl: null,
        issue: 'GAS_WEBAPP_URL harus berasal dari domain resmi script.google.com.',
      };
    }
    if (parsed.pathname.endsWith('/dev')) {
      return {
        validUrl: parsed.toString(),
        issue:
          'GAS_WEBAPP_URL masih memakai URL uji (/dev). Deploy Web App dan salin URL produksi yang berakhiran /exec.',
      };
    }
    return { validUrl: parsed.toString(), issue: null };
  } catch {
    return {
      validUrl: null,
      issue: 'Format GAS_WEBAPP_URL tidak valid.',
    };
  }
}

function getGasConfig(): { cfg: GasConfig | null; issue: string | null; hasGasUrl: boolean } {
  const rawUrl = cleanEnvVal(process.env.GAS_WEBAPP_URL) || DEFAULT_GAS_WEBAPP_URL;
  const secret = cleanEnvVal(process.env.GAS_API_SECRET);
  if (!rawUrl) {
    return { cfg: null, issue: null, hasGasUrl: false };
  }
  const { validUrl, issue } = validateGasUrl(rawUrl);
  if (!validUrl) {
    return { cfg: null, issue, hasGasUrl: true };
  }
  return { cfg: { url: validUrl, secret }, issue, hasGasUrl: true };
}

function getRedisCredentials(): { url: string; token: string } | null {
  const url = cleanEnvVal(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
  const token = cleanEnvVal(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getStorageMode(): StorageMode {
  const { cfg } = getGasConfig();
  if (cfg) return 'apps-script';
  if (getRedisCredentials()) return 'redis';
  if (isVercelRuntime()) return 'vercel-tmp';
  return 'disk';
}

function getLocalStorePath(): string {
  if (isVercelRuntime()) {
    return '/tmp/dzikir-analytics-store.json';
  }
  const baseDir = path.resolve(process.cwd(), '.data');
  return path.join(baseDir, 'visitor-analytics.json');
}

async function callGasWebApp(
  cfg: GasConfig,
  op:
    | 'readConfig'
    | 'readDashboard'
    | 'writeConfig'
    | 'recordHit'
    | 'updateDuration'
    | 'updateCity'
    | 'purgeVisits',
  payload: Record<string, unknown> = {}
): Promise<GasResponsePayload> {
  const bodyObj: Record<string, unknown> = { op, ...payload };
  if (cfg.secret) {
    bodyObj.secret = cfg.secret;
  }

  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
    redirect: 'follow',
    signal: AbortSignal.timeout(9000),
  });

  const text = await resp.text();
  const trimmed = text.trim();

  if (trimmed.startsWith('<')) {
    throw new Error(
      'GAS_HTML_RESPONSE: Google Apps Script mengembalikan halaman login/HTML. Pastikan Deploy Web App diatur "Who has access: Anyone" (Siapa saja) dan memakai URL /exec.'
    );
  }

  let parsed: GasResponsePayload;
  try {
    parsed = JSON.parse(trimmed) as GasResponsePayload;
  } catch {
    throw new Error(
      `GAS_INVALID_JSON: Respons Google Apps Script tidak valid (HTTP ${resp.status}).`
    );
  }

  if (!resp.ok || parsed.ok === false) {
    throw new Error(parsed.error || `Google Apps Script error (HTTP ${resp.status}).`);
  }

  return parsed;
}

function mapGasStore(payload: GasResponsePayload): AnalyticsStoreData {
  const cfg = payload.config ?? {};
  const auth: StoredOwnerAuth | null =
    typeof cfg.authSalt === 'string' &&
    typeof cfg.authHash === 'string' &&
    cfg.authSalt.length >= 16 &&
    cfg.authHash.length >= 64
      ? {
          salt: cfg.authSalt,
          hash: cfg.authHash,
          updatedAtMs: typeof cfg.updatedAtMs === 'number' ? cfg.updatedAtMs : Date.now(),
        }
      : null;

  const rawEvents = Array.isArray(payload.events) ? payload.events : [];
  const events: StoredVisitEvent[] = [];
  for (const item of rawEvents) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.visitorId !== 'string') continue;
    const overlayCity = visitCityOverlay.get(r.id);
    const rawCity = typeof r.city === 'string' ? r.city : '';
    events.push({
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
      city: overlayCity || rawCity,
      isNewVisitor: Boolean(r.isNewVisitor),
      createdAtMs:
        typeof r.createdAtMs === 'number' ? r.createdAtMs : Number(r.createdAtMs || Date.now()),
      durationSec: Math.max(
        0,
        Math.round(Number(r.durationSec ?? 0)) || 0,
        visitDurationOverlay.get(r.id) ?? 0
      ),
    });
  }

  const totalNum = Number(cfg.totalHits ?? payload.totalHits ?? events.length);
  return {
    version: 1,
    totalHits: Number.isFinite(totalNum) && totalNum >= 0 ? Math.max(Math.round(totalNum), events.length) : events.length,
    excludeOwnerVisits:
      typeof cfg.excludeOwnerVisits === 'boolean' ? cfg.excludeOwnerVisits : true,
    auth,
    sessionSecret:
      typeof cfg.sessionSecret === 'string' && cfg.sessionSecret.length >= 32
        ? cfg.sessionSecret
        : null,
    events: events.slice(0, MAX_EVENTS),
  };
}

function normalizeStore(raw: unknown): AnalyticsStoreData {
  const empty = createEmptyStore();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Record<string, unknown>;
  const authRaw =
    obj.auth && typeof obj.auth === 'object' ? (obj.auth as Record<string, unknown>) : null;
  const auth: StoredOwnerAuth | null =
    authRaw &&
    typeof authRaw.salt === 'string' &&
    typeof authRaw.hash === 'string' &&
    authRaw.salt.length >= 16 &&
    authRaw.hash.length >= 64
      ? {
          salt: authRaw.salt,
          hash: authRaw.hash,
          updatedAtMs: typeof authRaw.updatedAtMs === 'number' ? authRaw.updatedAtMs : Date.now(),
        }
      : null;

  const events = Array.isArray(obj.events)
    ? (obj.events.filter((e) => e && typeof e === 'object') as StoredVisitEvent[]).slice(
        0,
        MAX_EVENTS
      )
    : [];

  return {
    version: 1,
    totalHits:
      typeof obj.totalHits === 'number' && Number.isFinite(obj.totalHits) && obj.totalHits >= 0
        ? Math.round(obj.totalHits)
        : events.length,
    excludeOwnerVisits:
      typeof obj.excludeOwnerVisits === 'boolean' ? obj.excludeOwnerVisits : true,
    auth,
    sessionSecret:
      typeof obj.sessionSecret === 'string' && obj.sessionSecret.length >= 32
        ? obj.sessionSecret
        : null,
    events,
  };
}

async function readStore(includeEvents = true): Promise<AnalyticsStoreData> {
  const { cfg } = getGasConfig();
  if (cfg) {
    const res = await callGasWebApp(cfg, includeEvents ? 'readDashboard' : 'readConfig', {
      limit: MAX_EVENTS,
    });
    return mapGasStore(res);
  }

  const redis = getRedisCredentials();
  if (redis) {
    try {
      const resp = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_STORE_KEY)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(4000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { result?: string | null };
        if (typeof json.result === 'string' && json.result.length > 0) {
          const parsed = normalizeStore(JSON.parse(json.result));
          memoryStore = parsed;
          return parsed;
        }
        const empty = createEmptyStore();
        memoryStore = empty;
        return empty;
      }
    } catch {
      // fall through
    }
  }

  if (memoryStore) {
    return memoryStore;
  }

  const filePath = getLocalStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = normalizeStore(JSON.parse(raw));
      memoryStore = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }

  const empty = createEmptyStore();
  memoryStore = empty;
  return empty;
}

async function writeStore(next: AnalyticsStoreData): Promise<void> {
  const trimmed: AnalyticsStoreData = {
    ...next,
    events: next.events.slice(0, MAX_EVENTS),
  };
  memoryStore = trimmed;

  const { cfg } = getGasConfig();
  if (cfg) {
    await callGasWebApp(cfg, 'writeConfig', {
      config: {
        totalHits: trimmed.totalHits,
        excludeOwnerVisits: trimmed.excludeOwnerVisits,
        authSalt: trimmed.auth?.salt ?? null,
        authHash: trimmed.auth?.hash ?? null,
        sessionSecret: trimmed.sessionSecret ?? null,
        updatedAtMs: Date.now(),
      },
    });
    return;
  }

  const redis = getRedisCredentials();
  if (redis) {
    try {
      await fetch(redis.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', REDIS_STORE_KEY, JSON.stringify(trimmed)]),
        signal: AbortSignal.timeout(4000),
      });
      return;
    } catch {
      // fallback
    }
  }

  const filePath = getLocalStorePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(trimmed), 'utf8');
  } catch {
    // ignore read-only disk
  }
}

function getEnvPasscode(): string {
  return cleanEnvVal(process.env.OWNER_PASSCODE);
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, saltHex, 64);
}

function createPasswordRecord(password: string): StoredOwnerAuth {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasswordScrypt(password, salt).toString('hex');
  return { salt, hash, updatedAtMs: Date.now() };
}

function verifyPasswordConstantTime(candidate: string, store: AnalyticsStoreData): boolean {
  if (store.auth) {
    try {
      const expected = Buffer.from(store.auth.hash, 'hex');
      const actual = hashPasswordScrypt(candidate, store.auth.salt);
      if (expected.length === actual.length && crypto.timingSafeEqual(expected, actual)) {
        return true;
      }
    } catch {
      // fall through to env passcode check
    }
  }
  const envPass = getEnvPasscode();
  if (envPass.length > 0) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

function getSigningKey(store: AnalyticsStoreData): Buffer {
  const envSecret = cleanEnvVal(process.env.OWNER_SESSION_SECRET);
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const envPass = getEnvPasscode();
  if (envPass.length > 0) {
    return crypto.scryptSync(envPass, 'dzikir-owner-session-v1', 32);
  }
  if (store.sessionSecret && store.sessionSecret.length >= 32) {
    return Buffer.from(store.sessionSecret, 'hex');
  }
  return EPHEMERAL_FALLBACK_KEY;
}

function issueSessionToken(store: AnalyticsStoreData): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + TOKEN_TTL_MS;
  const payloadB64 = Buffer.from(
    JSON.stringify({ role: 'owner', iat: now, exp: expiresAt })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey(store))
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sig}`, expiresAt };
}

function verifySessionToken(req: ApiReqLike, store: AnalyticsStoreData): boolean {
  const rawAuth = req.headers?.authorization ?? req.headers?.Authorization;
  const headerVal = Array.isArray(rawAuth) ? (rawAuth[0] ?? '') : (rawAuth ?? '');
  if (!headerVal.startsWith('Bearer ')) return false;
  const token = headerVal.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSigningKey(store))
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== actualSig.length) return false;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return false;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (payload.role !== 'owner') return false;
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export function readParam(val: unknown): string {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return '';
}

export async function readBodyObject(req: ApiReqLike): Promise<Record<string, unknown>> {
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
  if (Buffer.isBuffer(raw)) {
    raw = raw.toString('utf8');
  }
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

function validateHitPayload(raw: Record<string, unknown>): StoredVisitEvent | null {
  const visitorId = typeof raw.visitorId === 'string' ? raw.visitorId.trim() : '';
  const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
  const rawPath = typeof raw.path === 'string' ? raw.path.trim() : '';
  const pageLabel = typeof raw.pageLabel === 'string' ? raw.pageLabel.trim() : '';
  const dateKey = typeof raw.dateKey === 'string' ? raw.dateKey.trim() : '';
  const hour = typeof raw.hour === 'number' ? Math.trunc(raw.hour) : -1;
  const deviceType = raw.deviceType as DeviceType;
  const osFamily = raw.osFamily as OsFamily;
  const appMode = raw.appMode as AppMode;
  const referrerHost = typeof raw.referrerHost === 'string' ? raw.referrerHost.trim() : '';
  const city = typeof raw.city === 'string' ? raw.city.trim() : '';
  const isNewVisitor = raw.isNewVisitor;

  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) return null;
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) return null;
  if (!/^\/[a-zA-Z0-9_\-/]{0,119}$/.test(rawPath)) return null;
  if (pageLabel.length < 1 || pageLabel.length > 64) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (!ALLOWED_DEVICES.has(deviceType)) return null;
  if (!ALLOWED_OS.has(osFamily)) return null;
  if (!ALLOWED_MODES.has(appMode)) return null;
  if (referrerHost.length < 1 || referrerHost.length > 80) return null;
  if (city.length > 64) return null;
  if (typeof isNewVisitor !== 'boolean') return null;

  return {
    id: `h_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`,
    visitorId,
    sessionId,
    path: rawPath,
    pageLabel,
    dateKey,
    hour,
    deviceType,
    osFamily,
    appMode,
    referrerHost,
    city,
    isNewVisitor,
    createdAtMs: Date.now(),
  };
}

function cleanGasErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.startsWith('GAS_HTML_RESPONSE:') || raw.startsWith('GAS_INVALID_JSON:')) {
    return raw.replace(/^GAS_[A-Z_]+:\s*/, '');
  }
  return raw || 'Koneksi ke Google Apps Script gagal. Periksa URL Web App (/exec) dan izin akses "Anyone".';
}

export default async function handler(req: ApiReqLike, res: ApiResLike): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const method = (req.method ?? 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.status(204).end?.();
      return;
    }

    const action = readParam(req.query?.action).trim().toLowerCase();
    const { cfg: gasCfg, issue: gasIssue, hasGasUrl } = getGasConfig();
    const storageMode = getStorageMode();
    const envDiagnostics = {
      hasGasUrl,
      gasUrlValid: !hasGasUrl || (gasCfg !== null && !gasIssue),
    };
    const envPass = getEnvPasscode();
    const usingEnvPasscode = envPass.length > 0;

    if (gasIssue) {
      if (method === 'GET' && action === 'status') {
        res.status(200).json({
          configured: usingEnvPasscode,
          usingEnvPasscode,
          storageMode,
          configError: gasIssue,
          envDiagnostics,
        });
        return;
      }
      if (method === 'POST' && (action === 'hit' || action === 'duration' || action === 'city')) {
        res.status(202).json({ ok: false, skipped: true });
        return;
      }
      res.status(400).json({ error: gasIssue });
      return;
    }

    // 1. Public silent visitor hit intake (write-only; skip readConfig when GAS is active so single round-trip stays fast)
    if (method === 'POST' && action === 'hit') {
      const body = await readBodyObject(req);
      const ev = validateHitPayload(body);
      if (!ev) {
        res.status(400).json({ ok: false, error: 'Payload kunjungan tidak valid.' });
        return;
      }
      if (isNonProdIntakeRequest(req, ev.referrerHost)) {
        res.status(200).json({ ok: false, skipped: true });
        return;
      }
      if (!ev.city) {
        ev.city = extractGeoCityFromHeaders(req);
      }
      ev.durationSec = 0;
      if (gasCfg) {
        try {
          await callGasWebApp(gasCfg, 'recordHit', { event: ev });
        } catch {
          res.status(202).json({ ok: false, skipped: true });
          return;
        }
      } else {
        const localStore = await readStore(true);
        const nextStore: AnalyticsStoreData = {
          ...localStore,
          totalHits: localStore.totalHits + 1,
          events: [ev, ...localStore.events].slice(0, MAX_EVENTS),
        };
        await writeStore(nextStore);
      }
      res.status(200).json({ ok: true, id: ev.id, city: ev.city });
      return;
    }

    // 1b. Public silent visitor duration update (write-only, never increments totalHits)
    if (method === 'POST' && action === 'duration') {
      const body = await readBodyObject(req);
      const visitId = typeof body.visitId === 'string' ? body.visitId.trim() : '';
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const rawDur = Number(body.durationSec);
      const durationSec = Number.isFinite(rawDur) ? Math.round(rawDur) : -1;

      if (
        !/^[a-zA-Z0-9_-]{8,64}$/.test(visitId) ||
        !/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) ||
        durationSec < 1 ||
        durationSec > 86400
      ) {
        res.status(400).json({ ok: false, error: 'Payload durasi tidak valid.' });
        return;
      }

      rememberVisitDuration(visitId, durationSec);

      if (gasCfg) {
        try {
          await callGasWebApp(gasCfg, 'updateDuration', {
            visitId,
            sessionId,
            durationSec,
          });
        } catch {
          // Keep warm memory overlay even if Apps Script hasn't added updateDuration yet
        }
      } else {
        const localStore = await readStore(true);
        let changed = false;
        const nextEvents = localStore.events.map((ev) => {
          if (ev.id === visitId) {
            const cur = ev.durationSec ?? 0;
            if (durationSec > cur) {
              changed = true;
              return { ...ev, durationSec };
            }
          }
          return ev;
        });
        if (changed) {
          await writeStore({ ...localStore, events: nextEvents });
        }
      }

      res.status(200).json({ ok: true });
      return;
    }

    // 1c. Public silent visitor city update when GPS resolves after initial hit (never increments totalHits)
    if (method === 'POST' && action === 'city') {
      const body = await readBodyObject(req);
      const visitId = typeof body.visitId === 'string' ? body.visitId.trim() : '';
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const city =
        typeof body.city === 'string' ? normalizeCityLabel(body.city).slice(0, 64) : '';

      if (
        !/^[a-zA-Z0-9_-]{8,64}$/.test(visitId) ||
        !/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) ||
        !city
      ) {
        res.status(400).json({ ok: false, error: 'Payload kota tidak valid.' });
        return;
      }

      rememberVisitCity(visitId, city);

      if (gasCfg) {
        try {
          await callGasWebApp(gasCfg, 'updateCity', {
            visitId,
            sessionId,
            city,
          });
        } catch {
          // Keep warm memory overlay even if Apps Script hasn't added updateCity yet
        }
      } else {
        const localStore = await readStore(true);
        let changed = false;
        const nextEvents = localStore.events.map((ev) => {
          if (ev.id === visitId && ev.city !== city) {
            changed = true;
            return { ...ev, city };
          }
          return ev;
        });
        if (changed) {
          await writeStore({ ...localStore, events: nextEvents });
        }
      }

      res.status(200).json({ ok: true, city });
      return;
    }

    const includeEventsOnRead = action === 'dashboard' || !gasCfg;

    let store: AnalyticsStoreData;
    try {
      store = await readStore(includeEventsOnRead);
    } catch (readErr) {
      if (gasCfg && method === 'GET' && action === 'status') {
        res.status(200).json({
          configured: usingEnvPasscode,
          usingEnvPasscode,
          storageMode,
          configError: cleanGasErrorMessage(readErr),
          envDiagnostics,
        });
        return;
      }
      throw readErr;
    }

    const configured = usingEnvPasscode || store.auth !== null;
    const passwordManagedOnlyByEnv = usingEnvPasscode && store.auth === null;

    // 2. Public auth-status check (never returns counts)
    if (method === 'GET' && action === 'status') {
      res.status(200).json({
        configured,
        usingEnvPasscode: passwordManagedOnlyByEnv,
        storageMode,
        configError: null,
        envDiagnostics,
      });
      return;
    }

    // 3. First-run bootstrap claim
    if (method === 'POST' && action === 'setup') {
      if (configured) {
        res.status(409).json({
          error: 'Password Owner sudah diatur. Silakan login menggunakan password yang ada.',
        });
        return;
      }
      const body = await readBodyObject(req);
      const password = typeof body.password === 'string' ? body.password : '';
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: 'Password Owner minimal 6 karakter dan maksimal 128 karakter.',
        });
        return;
      }
      const nextStore: AnalyticsStoreData = {
        ...store,
        auth: createPasswordRecord(password),
        sessionSecret: store.sessionSecret || crypto.randomBytes(32).toString('hex'),
      };
      await writeStore(nextStore);
      const { token, expiresAt } = issueSessionToken(nextStore);
      res.status(200).json({
        token,
        expiresAt,
        excludeOwnerVisits: nextStore.excludeOwnerVisits,
        usingEnvPasscode: false,
        storageMode,
      });
      return;
    }

    // 4. Owner password login
    if (method === 'POST' && action === 'login') {
      if (!configured) {
        res.status(400).json({ error: 'Password Owner belum dibuat.' });
        return;
      }
      const body = await readBodyObject(req);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!password || password.length > 128) {
        res.status(400).json({ error: 'Masukkan password Owner.' });
        return;
      }
      if (!verifyPasswordConstantTime(password, store)) {
        res.status(401).json({ error: 'Password Owner salah.' });
        return;
      }
      let activeStore = store;
      if (!store.sessionSecret && (!usingEnvPasscode || store.auth !== null)) {
        activeStore = {
          ...store,
          sessionSecret: crypto.randomBytes(32).toString('hex'),
        };
        await writeStore(activeStore);
      }
      const { token, expiresAt } = issueSessionToken(activeStore);
      res.status(200).json({
        token,
        expiresAt,
        excludeOwnerVisits: activeStore.excludeOwnerVisits,
        usingEnvPasscode: passwordManagedOnlyByEnv,
        storageMode,
      });
      return;
    }

    // All routes below require verified Owner Bearer token
    if (!verifySessionToken(req, store)) {
      res.status(401).json({ error: 'Sesi Owner tidak valid atau sudah berakhir.' });
      return;
    }

    if (method === 'GET' && action === 'dashboard') {
      const excludedSessionIds = new Set<string>();
      for (const ev of store.events) {
        if (isExcludedSourceHost(ev.referrerHost, true) && ev.sessionId) {
          excludedSessionIds.add(ev.sessionId);
        }
      }

      let excludedCount = 0;
      const publicEvents: StoredVisitEvent[] = [];
      const practiceMarkers: StoredVisitEvent[] = [];
      const communityInputEvents: StoredVisitEvent[] = [];
      for (const ev of store.events) {
        const isExcludedHostOrSession =
          isExcludedSourceHost(ev.referrerHost, true) ||
          (Boolean(ev.sessionId) && excludedSessionIds.has(ev.sessionId));
        if (isExcludedHostOrSession) {
          excludedCount += 1;
          continue;
        }
        communityInputEvents.push(ev);
        if (ev.path.startsWith(DZIKIR_INTERNAL_PREFIX)) {
          excludedCount += 1;
          practiceMarkers.push(ev);
        } else {
          publicEvents.push(ev);
        }
      }

      const todayJakartaKey = getJakartaDateKey();
      const localToday = computeCommunityStats(communityInputEvents, todayJakartaKey);
      const misykatToday = await fetchMisykatCommunityStats(todayJakartaKey).catch(
        () => ZERO_MISYKAT_STATS
      );

      // Persist today's Misykat counts into persistent storage whenever higher than recorded snapshot
      const misykatHistory = extractMisykatHistory(practiceMarkers);
      const recordedToday = misykatHistory[todayJakartaKey] ?? { pagiDone: 0, petangDone: 0 };
      const memToday = persistedMisykatSnapshot.get(todayJakartaKey);
      const knownPagi = Math.max(recordedToday.pagiDone, memToday?.pagiDone ?? 0);
      const knownPetang = Math.max(recordedToday.petangDone, memToday?.petangDone ?? 0);

      if (
        !isNonProdIntakeRequest(req, '') &&
        (misykatToday.pagiDone > knownPagi || misykatToday.petangDone > knownPetang)
      ) {
        const nextPagi = Math.max(knownPagi, misykatToday.pagiDone);
        const nextPetang = Math.max(knownPetang, misykatToday.petangDone);
        const now = new Date();
        const snapEv: StoredVisitEvent = {
          id: `mz_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`,
          visitorId: 'misykat_sync',
          sessionId: 'misykat_sync',
          path: MISYKAT_SNAPSHOT_PATH,
          pageLabel: formatMisykatSnapshotLabel(nextPagi, nextPetang),
          dateKey: todayJakartaKey,
          hour: getJakartaHour(now),
          deviceType: 'desktop',
          osFamily: 'Lainnya',
          appMode: 'browser',
          referrerHost: 'internal',
          city: '',
          isNewVisitor: false,
          createdAtMs: Date.now(),
          durationSec: 0,
        };
        persistedMisykatSnapshot.set(todayJakartaKey, {
          pagiDone: nextPagi,
          petangDone: nextPetang,
          writtenAtMs: Date.now(),
        });
        try {
          if (gasCfg) {
            await callGasWebApp(gasCfg, 'recordHit', { event: snapEv });
          } else {
            await writeStore({
              ...store,
              totalHits: store.totalHits + 1,
              events: [snapEv, ...store.events].slice(0, MAX_EVENTS),
            });
          }
          practiceMarkers.unshift(snapEv);
          misykatHistory[todayJakartaKey] = { pagiDone: nextPagi, petangDone: nextPetang };
          excludedCount += 1;
        } catch {
          persistedMisykatSnapshot.set(todayJakartaKey, {
            pagiDone: knownPagi,
            petangDone: knownPetang,
            writtenAtMs: 0,
          });
        }
      } else if (knownPagi > 0 || knownPetang > 0) {
        misykatHistory[todayJakartaKey] = {
          pagiDone: Math.max(knownPagi, misykatToday.pagiDone),
          petangDone: Math.max(knownPetang, misykatToday.petangDone),
        };
      }

      res.status(200).json({
        totalHits: Math.max(publicEvents.length, store.totalHits - excludedCount),
        events: publicEvents,
        practiceMarkers,
        misykatHistory,
        practiceToday: {
          dateKey: todayJakartaKey,
          local: localToday,
          misykat: misykatToday,
        },
        excludeOwnerVisits: store.excludeOwnerVisits,
        usingEnvPasscode: passwordManagedOnlyByEnv,
        storageMode,
      });
      return;
    }

    if (method === 'POST' && action === 'settings') {
      const body = await readBodyObject(req);
      if (typeof body.excludeOwnerVisits !== 'boolean') {
        res.status(400).json({ error: 'Pengaturan tidak valid.' });
        return;
      }
      const nextStore: AnalyticsStoreData = {
        ...store,
        excludeOwnerVisits: body.excludeOwnerVisits,
      };
      await writeStore(nextStore);
      res.status(200).json({ ok: true, excludeOwnerVisits: nextStore.excludeOwnerVisits });
      return;
    }

    if (method === 'POST' && action === 'change-password') {
      if (passwordManagedOnlyByEnv) {
        res.status(409).json({
          error: 'Password dikelola melalui environment variable OWNER_PASSCODE di server.',
        });
        return;
      }
      const body = await readBodyObject(req);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (!verifyPasswordConstantTime(currentPassword, store)) {
        res.status(401).json({ error: 'Password saat ini salah.' });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const nextStore: AnalyticsStoreData = {
        ...store,
        auth: createPasswordRecord(newPassword),
      };
      await writeStore(nextStore);
      const { token, expiresAt } = issueSessionToken(nextStore);
      res.status(200).json({ ok: true, token, expiresAt });
      return;
    }

    if (method === 'POST' && action === 'purge') {
      const body = await readBodyObject(req);
      const resetTotal = body.resetTotal === true;
      visitDurationOverlay.clear();
      visitCityOverlay.clear();
      if (gasCfg) {
        const resGas = await callGasWebApp(gasCfg, 'purgeVisits', { resetTotal });
        const nextTotal =
          typeof resGas.totalHits === 'number'
            ? resGas.totalHits
            : resetTotal
              ? 0
              : store.totalHits;
        res.status(200).json({ ok: true, totalHits: nextTotal });
        return;
      }
      const nextStore: AnalyticsStoreData = {
        ...store,
        totalHits: resetTotal ? 0 : store.totalHits,
        events: [],
      };
      await writeStore(nextStore);
      res.status(200).json({ ok: true, totalHits: nextStore.totalHits });
      return;
    }

    res.status(400).json({ error: 'Aksi tidak dikenali.' });
  } catch (err) {
    console.error('Owner analytics error:', err);
    const { cfg } = getGasConfig();
    res.status(500).json({
      error: cfg ? cleanGasErrorMessage(err) : 'Terjadi gangguan pada server analisa.',
    });
  }
}

