const AUDIO_CACHE_NAME = 'murottal-v1';
const VOLUME_STORAGE_KEY = 'dzikir_audio_volume';
const SPEED_STORAGE_KEY = 'dzikir_audio_speed';

export interface QueueTrack {
  url?: string;
  surah?: number;
  from?: number;
  to?: number;
  repeat: number;
  itemIndex: number;
  basmalah?: boolean;
}

interface InternalItem {
  url?: string;
  surahNumber?: number;
  ayahNumber?: number;
  repeatEndOf?: number;
}

export interface AudioPlayerState {
  playing: boolean;
  loading: boolean;
  currentKey: string;
  autoplay: boolean;
}

let state: AudioPlayerState = {
  playing: false,
  loading: false,
  currentKey: '',
  autoplay: false,
};

const listeners = new Set<() => void>();
const tickListeners = new Set<() => void>();
let queue: InternalItem[] = [];
let queueIndex = 0;
let playToken = 0;
let objectUrl: string | null = null;
let repeatEndCallback: ((itemIndex: number, isQueueEnd: boolean) => void) | null = null;
let playbackSpeed = (() => {
  if (typeof window === 'undefined') return 1;
  try {
    const saved = Number(localStorage.getItem(SPEED_STORAGE_KEY));
    return [0.5, 0.75, 1, 1.25, 1.5, 2].includes(saved) ? saved : 1;
  } catch {
    return 1;
  }
})();

const audioEl = typeof Audio !== 'undefined' ? new Audio() : ({} as HTMLAudioElement);
if (typeof Audio !== 'undefined') {
  audioEl.preload = 'auto';
  audioEl.volume = getStoredVolume();
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<AudioPlayerState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeAudioState(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function subscribeAudioTick(fn: () => void): () => void {
  tickListeners.add(fn);
  return () => {
    tickListeners.delete(fn);
  };
}

export function getAudioState(): AudioPlayerState {
  return state;
}

export function getStoredVolume(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null || raw.trim() === '') return 1;
    const val = Number(raw);
    return Number.isFinite(val) && val >= 0 && val <= 1 ? val : 1;
  } catch {
    return 1;
  }
}

export function setAudioVolume(vol: number): void {
  const clamped = Math.max(0, Math.min(1, vol));
  audioEl.volume = clamped;
  try {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
  } catch {
    // ignore
  }
}

export function setAudioSpeed(speed: number): void {
  playbackSpeed = speed;
  audioEl.playbackRate = speed;
  localStorage.setItem(SPEED_STORAGE_KEY, String(speed));
}

export function getAudioCurrentTime(): number {
  return audioEl.currentTime;
}

export function setRepeatEndCallback(
  cb: ((itemIndex: number, isQueueEnd: boolean) => void) | null
): void {
  repeatEndCallback = cb;
}

export function getQuranAyahUrl(surah: number, ayah: number): string {
  const pad = (n: number) => String(n).padStart(3, '0');
  return `https://everyayah.com/data/Alafasy_128kbps/${pad(surah)}${pad(ayah)}.mp3`;
}

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(AUDIO_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function cacheAudioUrl(url: string): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;
  if (await cache.match(url)) return true;
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    await cache.put(url, res);
    return true;
  } catch {
    return false;
  }
}

export async function getCachedAudioUrls(): Promise<Set<string>> {
  const cache = await openCache();
  if (!cache) return new Set();
  const keys = await cache.keys();
  return new Set(keys.map((req) => req.url));
}

export async function uncacheAudioUrls(urls: string[]): Promise<number> {
  const cache = await openCache();
  if (!cache) return 0;
  let removed = 0;
  for (const url of new Set(urls)) {
    if (await cache.delete(url)) removed++;
  }
  return removed;
}

async function resolvePlayableUrl(url: string): Promise<string> {
  const cache = await openCache();
  const hit = await cache?.match(url);
  if (!hit) return url;
  const blob = await hit.blob();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(blob);
  return objectUrl;
}

async function playInternalItem(item: InternalItem): Promise<void> {
  const token = ++playToken;
  const rawUrl = item.url ?? getQuranAyahUrl(item.surahNumber ?? 1, item.ayahNumber ?? 1);
  const key = item.url ? item.url : `${item.surahNumber}_${item.ayahNumber}`;

  setState({ currentKey: key, loading: true });

  const cachedUrl = await resolvePlayableUrl(rawUrl);
  if (token !== playToken) {
    if (cachedUrl !== rawUrl) URL.revokeObjectURL(cachedUrl);
    return;
  }

  audioEl.src = cachedUrl;
  audioEl.volume = getStoredVolume();
  audioEl.playbackRate = playbackSpeed;

  try {
    await audioEl.play();
  } catch {
    if (token !== playToken) return;
    setState({ playing: false, loading: false });
  }
}

if (typeof audioEl.addEventListener === 'function') {
  audioEl.addEventListener('playing', () => {
    setState({ playing: true, loading: false });
  });

  audioEl.addEventListener('timeupdate', () => {
    tickListeners.forEach((fn) => fn());
  });

  audioEl.addEventListener('pause', () => {
    if (audioEl.ended && state.autoplay && queueIndex < queue.length - 1) {
      return;
    }
    setState({ playing: false, loading: false });
  });

  audioEl.addEventListener('waiting', () => {
    setState({ loading: true });
  });

  audioEl.addEventListener('ended', () => {
    const cur = queue[queueIndex];
    const isEnd = queueIndex >= queue.length - 1;
    if (cur?.repeatEndOf !== undefined) {
      repeatEndCallback?.(cur.repeatEndOf, isEnd);
    }
    if (state.autoplay && !isEnd) {
      queueIndex++;
      void playInternalItem(queue[queueIndex]);
    } else {
      setState({ playing: false, loading: false, autoplay: false, currentKey: '' });
    }
  });

  audioEl.addEventListener('error', () => {
    if (state.autoplay && queueIndex < queue.length - 1) {
      queueIndex++;
      void playInternalItem(queue[queueIndex]);
    } else {
      setState({ playing: false, loading: false, autoplay: false, currentKey: '' });
    }
  });
}

export async function playQueue(tracks: QueueTrack[]): Promise<void> {
  const items: InternalItem[] = [];
  for (const t of tracks) {
    if (t.url) {
      for (let i = 0; i < t.repeat; i++) {
        items.push({ url: t.url, repeatEndOf: t.itemIndex });
      }
      continue;
    }
    if (t.surah && t.from && t.to) {
      for (let r = 0; r < t.repeat; r++) {
        if (t.basmalah) {
          items.push({ surahNumber: 1, ayahNumber: 1 });
        }
        for (let a = t.from; a <= t.to; a++) {
          items.push({
            surahNumber: t.surah,
            ayahNumber: a,
            repeatEndOf: a === t.to ? t.itemIndex : undefined,
          });
        }
      }
    }
  }
  if (!items.length) return;
  queue = items;
  queueIndex = 0;
  setState({ autoplay: true });
  await playInternalItem(items[0]);
}

export async function playSingleAyah(surah: number, ayah: number): Promise<void> {
  const key = `${surah}_${ayah}`;
  if (state.currentKey === key) {
    if (state.playing) audioEl.pause();
    else await audioEl.play().catch(() => {});
    return;
  }
  queue = [{ surahNumber: surah, ayahNumber: ayah }];
  queueIndex = 0;
  setState({ autoplay: false });
  await playInternalItem(queue[0]);
}

export function pauseAudio(): void {
  audioEl.pause();
}

export async function resumeAudio(): Promise<void> {
  try {
    await audioEl.play();
  } catch {
    // ignore
  }
}

export function stopAudio(): void {
  playToken++;
  audioEl.pause();
  try {
    audioEl.currentTime = 0;
  } catch {
    // ignore
  }
  queue = [];
  queueIndex = 0;
  setState({ playing: false, loading: false, autoplay: false, currentKey: '' });
}

// Web Audio Chime for completion
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockWebAudio(): void {
  getAudioContext();
}

function playTone(freq: number, delaySec: number, durSec: number, gainVal: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durSec + 0.02);
}

export function playCompletionFanfare(): void {
  playTone(523.25, 0, 0.16, 0.11);
  playTone(659.25, 0.09, 0.16, 0.11);
  playTone(783.99, 0.18, 0.18, 0.11);
  playTone(1046.5, 0.28, 0.3, 0.13);
}
