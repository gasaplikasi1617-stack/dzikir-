import { INITIAL_YOUTUBE_IDS } from '../data/dzikirData';
import { toDateKey } from './prayerAndHijri';
import { getCommunityClientContext, isExcludedPreviewSession } from './visitorAnalytics';

export interface CommunityStats {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
  quranDone: number;
  quranActive: number;
  quranMaxSec: number;
}

const MANIFEST_CACHE_KEY = 'cache:dzikir_audio_manifest';
const MANIFEST_TTL_MS = 216e5; // 6 hours
const COMMUNITY_CACHE_KEY = 'cache:dzikir_community_v1';
const COMMUNITY_SYNCED_KEY = 'dzikir_community_synced_v1';
const COMMUNITY_EVENT_NAME = 'dzikir:community-updated';

interface ManifestCache {
  at: number;
  youtube: Record<string, string>;
}

const listeners = new Set<() => void>();
let manifestCache: ManifestCache = loadInitialManifest();
let inflightManifest: Promise<void> | null = null;
const inflightCommunitySync = new Set<string>();

function loadInitialManifest(): ManifestCache {
  try {
    const raw = localStorage.getItem(MANIFEST_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          at: typeof parsed.at === 'number' ? parsed.at : 0,
          youtube: { ...INITIAL_YOUTUBE_IDS, ...(parsed.youtube ?? {}) },
        };
      }
    }
  } catch {
    // ignore
  }
  return { at: 0, youtube: { ...INITIAL_YOUTUBE_IDS } };
}

export function subscribeYouTubeManifest(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getYouTubeId(id: string): string | null {
  return manifestCache.youtube[id] ?? INITIAL_YOUTUBE_IDS[id] ?? null;
}

export async function refreshYouTubeManifest(): Promise<void> {
  if (Date.now() - manifestCache.at < MANIFEST_TTL_MS) return;
  if (inflightManifest) return inflightManifest;

  inflightManifest = (async () => {
    try {
      const res = await fetch('/api/v1/dzikir-audio');
      if (!res.ok) return;
      const json = await res.json();
      const youtube = json?.data?.youtube;
      if (youtube && typeof youtube === 'object') {
        manifestCache = {
          at: Date.now(),
          youtube: { ...INITIAL_YOUTUBE_IDS, ...youtube },
        };
        localStorage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(manifestCache));
        listeners.forEach((fn) => fn());
      }
    } catch {
      // keep initial IDs safely
    } finally {
      inflightManifest = null;
    }
  })();

  return inflightManifest;
}

function parseCommunityPayload(raw: unknown): CommunityStats | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.success || !obj.data || typeof obj.data !== 'object') return null;
  const d = obj.data as Record<string, unknown>;
  return {
    pagiDone: Number(d.pagiDone ?? 0),
    petangDone: Number(d.petangDone ?? 0),
    activePagi: Number(d.activePagi ?? 0),
    activePetang: Number(d.activePetang ?? 0),
    quranDone: Number(d.quranDone ?? 0),
    quranActive: Number(d.quranActive ?? 0),
    quranMaxSec: Number(d.quranMaxSec ?? 0),
  };
}

function saveCachedCommunityStats(dateKey: string, stats: CommunityStats): void {
  try {
    localStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify({ dateKey, stats }));
  } catch {
    // ignore
  }
}

export function getInitialCommunityStats(
  dateKey: string = toDateKey(new Date())
): CommunityStats {
  try {
    const raw = localStorage.getItem(COMMUNITY_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { dateKey?: string; stats?: CommunityStats };
      if (parsed?.dateKey === dateKey && parsed.stats) {
        return {
          pagiDone: Number(parsed.stats.pagiDone ?? 0),
          petangDone: Number(parsed.stats.petangDone ?? 0),
          activePagi: Number(parsed.stats.activePagi ?? 0),
          activePetang: Number(parsed.stats.activePetang ?? 0),
          quranDone: Number(parsed.stats.quranDone ?? 0),
          quranActive: Number(parsed.stats.quranActive ?? 0),
          quranMaxSec: Number(parsed.stats.quranMaxSec ?? 0),
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    pagiDone: 0,
    petangDone: 0,
    activePagi: 0,
    activePetang: 0,
    quranDone: 0,
    quranActive: 0,
    quranMaxSec: 0,
  };
}

export async function fetchCommunityStats(
  dateKey: string = toDateKey(new Date())
): Promise<CommunityStats | null> {
  try {
    const res = await fetch(
      `/api/v1/dzikir/community?dateKey=${encodeURIComponent(dateKey)}&_t=${Date.now()}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const stats = parseCommunityPayload(json);
    if (stats) {
      saveCachedCommunityStats(dateKey, stats);
    }
    return stats;
  } catch {
    return null;
  }
}

export function subscribeCommunityStats(fn: (stats: CommunityStats) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onUpdate = (e: Event) => {
    const detail = (e as CustomEvent<CommunityStats>).detail;
    if (detail) fn(detail);
  };
  window.addEventListener(COMMUNITY_EVENT_NAME, onUpdate);
  return () => {
    window.removeEventListener(COMMUNITY_EVENT_NAME, onUpdate);
  };
}

export async function reportDzikirCompletion(
  kind: 'pagi' | 'petang' | 'quran',
  dateKey: string = toDateKey(new Date())
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (isExcludedPreviewSession()) return;

  try {
    const raw = localStorage.getItem(COMMUNITY_SYNCED_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as { dateKey?: string; pagi?: boolean; petang?: boolean; quran?: boolean })
      : {};
    if (parsed.dateKey === dateKey && parsed[kind] === true) {
      return;
    }
  } catch {
    // ignore storage errors
  }

  const syncKey = `${dateKey}:${kind}`;
  if (inflightCommunitySync.has(syncKey)) return;
  inflightCommunitySync.add(syncKey);

  try {
    const ctx = getCommunityClientContext();
    const res = await fetch('/api/v1/dzikir/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind,
        dateKey,
        visitorId: ctx.visitorId,
        sessionId: ctx.sessionId,
        deviceType: ctx.deviceType,
        osFamily: ctx.osFamily,
        appMode: ctx.appMode,
      }),
      keepalive: true,
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    if (json?.success) {
      try {
        const raw = localStorage.getItem(COMMUNITY_SYNCED_KEY);
        const prev = raw
          ? (JSON.parse(raw) as {
              dateKey?: string;
              pagi?: boolean;
              petang?: boolean;
              quran?: boolean;
            })
          : {};
        const next =
          prev.dateKey === dateKey
            ? { ...prev, dateKey, [kind]: true }
            : { dateKey, [kind]: true };
        localStorage.setItem(COMMUNITY_SYNCED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      const stats = parseCommunityPayload(json);
      if (stats) {
        saveCachedCommunityStats(dateKey, stats);
        window.dispatchEvent(new CustomEvent(COMMUNITY_EVENT_NAME, { detail: stats }));
      }
    }
  } catch {
    // Silent background sync
  } finally {
    inflightCommunitySync.delete(syncKey);
  }
}
