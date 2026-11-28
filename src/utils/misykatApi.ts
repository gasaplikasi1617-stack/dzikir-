import { INITIAL_YOUTUBE_IDS } from '../data/dzikirData';

export interface CommunityStats {
  pagiDone: number;
  petangDone: number;
  activePagi: number;
  activePetang: number;
}

const MANIFEST_CACHE_KEY = 'cache:dzikir_audio_manifest';
const MANIFEST_TTL_MS = 216e5; // 6 hours

interface ManifestCache {
  at: number;
  youtube: Record<string, string>;
}

const listeners = new Set<() => void>();
let manifestCache: ManifestCache = loadInitialManifest();
let inflightManifest: Promise<void> | null = null;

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

export async function fetchCommunityStats(): Promise<CommunityStats | null> {
  try {
    const res = await fetch('/api/v1/dzikir/community');
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json?.data) return null;
    return {
      pagiDone: Number(json.data.pagiDone ?? 0),
      petangDone: Number(json.data.petangDone ?? 0),
      activePagi: Number(json.data.activePagi ?? 0),
      activePetang: Number(json.data.activePetang ?? 0),
    };
  } catch {
    return null;
  }
}
