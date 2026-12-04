import {
  ALLOWED_DEVICES,
  ALLOWED_MODES,
  ALLOWED_OS,
  DZIKIR_INTERNAL_PREFIX,
  readBodyObject,
  readCommunityEvents,
  readParam,
  recordCommunityDzikirDone,
  type ApiReqLike,
  type ApiResLike,
  type AppMode,
  type DeviceType,
  type OsFamily,
  type StoredVisitEvent,
} from '../../owner-analytics';

const DZIKIR_PAGI_PATHS = new Set(['/dzikir/pagi', '/dzikir/pagi/video']);
const DZIKIR_PETANG_PATHS = new Set(['/dzikir/petang', '/dzikir/petang/video']);
const PAGI_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}pagi-done`;
const PETANG_DONE_PATH = `${DZIKIR_INTERNAL_PREFIX}petang-done`;
const ACTIVE_WINDOW_MS = 180_000;
const MIN_READ_COMPLETE_SEC = 20;

export interface CommunityStatsPayload {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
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

function computeCommunityStats(
  events: StoredVisitEvent[],
  targetDateKey: string,
  nowMs = Date.now()
): CommunityStatsPayload {
  const explicitPagiDoneSet = new Set<string>();
  const explicitPetangDoneSet = new Set<string>();
  const readPagiSet = new Set<string>();
  const readPetangSet = new Set<string>();
  const latestRealByVisitor = new Map<string, StoredVisitEvent>();

  for (const ev of events) {
    if (!ev || !ev.visitorId) continue;
    const evDateKey = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey)
      ? ev.dateKey
      : getJakartaDateKey(new Date(ev.createdAtMs || nowMs));
    const durSec = Math.max(0, Number(ev.durationSec ?? 0) || 0);

    if (evDateKey === targetDateKey) {
      if (ev.path === PAGI_DONE_PATH) {
        explicitPagiDoneSet.add(ev.visitorId);
      } else if (ev.path === PETANG_DONE_PATH) {
        explicitPetangDoneSet.add(ev.visitorId);
      } else if (DZIKIR_PAGI_PATHS.has(ev.path) && durSec >= MIN_READ_COMPLETE_SEC) {
        readPagiSet.add(ev.visitorId);
      } else if (DZIKIR_PETANG_PATHS.has(ev.path) && durSec >= MIN_READ_COMPLETE_SEC) {
        readPetangSet.add(ev.visitorId);
      }
    }

    if (!ev.path.startsWith(DZIKIR_INTERNAL_PREFIX)) {
      const prev = latestRealByVisitor.get(ev.visitorId);
      if (!prev || ev.createdAtMs > prev.createdAtMs) {
        latestRealByVisitor.set(ev.visitorId, ev);
      }
    }
  }

  const activePagiSet = new Set<string>();
  const activePetangSet = new Set<string>();

  for (const [visitorId, latestEv] of latestRealByVisitor.entries()) {
    const durationMs = Math.max(0, Number(latestEv.durationSec ?? 0) || 0) * 1000;
    const lastActiveMs = latestEv.createdAtMs + durationMs;
    if (nowMs - lastActiveMs <= ACTIVE_WINDOW_MS && lastActiveMs <= nowMs + 60_000) {
      if (DZIKIR_PAGI_PATHS.has(latestEv.path) && !explicitPagiDoneSet.has(visitorId)) {
        activePagiSet.add(visitorId);
      } else if (DZIKIR_PETANG_PATHS.has(latestEv.path) && !explicitPetangDoneSet.has(visitorId)) {
        activePetangSet.add(visitorId);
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
      const kind = body.kind === 'pagi' || body.kind === 'petang' ? body.kind : null;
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

      await recordCommunityDzikirDone({
        kind,
        dateKey,
        visitorId,
        sessionId,
        deviceType,
        osFamily,
        appMode,
      });

      const events = await readCommunityEvents();
      const stats = computeCommunityStats(events, dateKey);
      res.status(200).json({ success: true, data: stats });
      return;
    } catch {
      res.status(200).json({
        success: false,
        data: { pagiDone: 0, petangDone: 0, activePagi: 0, activePetang: 0 },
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
      const events = await readCommunityEvents();
      const stats = computeCommunityStats(events, targetDateKey);
      res.status(200).json({ success: true, data: stats });
    } catch {
      res.status(200).json({
        success: true,
        data: { pagiDone: 0, petangDone: 0, activePagi: 0, activePetang: 0 },
      });
    }
    return;
  }

  res.status(405).json({ success: false, error: 'Method not allowed' });
}
