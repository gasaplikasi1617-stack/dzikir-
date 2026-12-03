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
export type StorageMode = 'redis' | 'disk' | 'vercel-tmp';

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

const MAX_EVENTS = 2000;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const REDIS_STORE_KEY = 'dzikir_owner_analytics_v1';
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

const ALLOWED_DEVICES = new Set<DeviceType>(['mobile', 'tablet', 'desktop']);
const ALLOWED_OS = new Set<OsFamily>(['Android', 'iOS', 'Windows', 'macOS', 'Linux', 'Lainnya']);
const ALLOWED_MODES = new Set<AppMode>(['pwa', 'browser']);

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

function isVercelRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NOW_REGION ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function getRedisCredentials(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getStorageMode(): StorageMode {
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

async function readStore(): Promise<AnalyticsStoreData> {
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
  return (process.env.OWNER_PASSCODE ?? '').trim();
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
  const envPass = getEnvPasscode();
  if (envPass.length > 0) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (!store.auth) return false;
  try {
    const expected = Buffer.from(store.auth.hash, 'hex');
    const actual = hashPasswordScrypt(candidate, store.auth.salt);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function getSigningKey(store: AnalyticsStoreData): Buffer {
  const envSecret = (process.env.OWNER_SESSION_SECRET ?? '').trim();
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

export default async function handler(req: ApiReqLike, res: ApiResLike): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const method = (req.method ?? 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.status(204).end?.();
      return;
    }

    const action = readParam(req.query?.action).trim().toLowerCase();
    const store = await readStore();
    const envPass = getEnvPasscode();
    const usingEnvPasscode = envPass.length > 0;
    const configured = usingEnvPasscode || store.auth !== null;
    const storageMode = getStorageMode();

    // 1. Public silent visitor hit intake (write-only)
    if (method === 'POST' && action === 'hit') {
      const body = await readBodyObject(req);
      const ev = validateHitPayload(body);
      if (!ev) {
        res.status(400).json({ ok: false, error: 'Payload kunjungan tidak valid.' });
        return;
      }
      const nextStore: AnalyticsStoreData = {
        ...store,
        totalHits: store.totalHits + 1,
        events: [ev, ...store.events].slice(0, MAX_EVENTS),
      };
      await writeStore(nextStore);
      res.status(200).json({ ok: true });
      return;
    }

    // 2. Public auth-status check (never returns counts)
    if (method === 'GET' && action === 'status') {
      res.status(200).json({
        configured,
        usingEnvPasscode,
        storageMode,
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
      if (!usingEnvPasscode && !store.sessionSecret) {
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
        usingEnvPasscode,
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
      res.status(200).json({
        totalHits: store.totalHits,
        events: store.events,
        excludeOwnerVisits: store.excludeOwnerVisits,
        usingEnvPasscode,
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
      if (usingEnvPasscode) {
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
    res.status(500).json({ error: 'Terjadi gangguan pada server analisa.' });
  }
}
