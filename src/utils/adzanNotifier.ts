import { stopAudio } from './audioPlayer';
import {
  formatClock,
  getAdzanSettings,
  getDailyPrayerSchedule,
  getStoredLocation,
  subscribeAdzanSettings,
  subscribeLocationChange,
  toDateKey,
  type AdzanSoundId,
  type PrayerKey,
} from './prayerAndHijri';

const AUDIO_CACHE_NAME = 'murottal-v1';
const NOTIFIED_STORAGE_KEY = (dateKey: string) => `adzan_notified_v1:${dateKey}`;

export interface AdzanSoundOption {
  id: AdzanSoundId;
  label: string;
  desc: string;
  url?: string;
  fallbackUrl?: string;
}

export const ADZAN_SOUNDS: AdzanSoundOption[] = [
  {
    id: 'alafasy',
    label: 'Adzan Misyari Rasyid Alafasy',
    desc: 'Merdu & jernih (default)',
    url: 'https://cdn.aladhan.com/audio/adhans/a9.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
  },
  {
    id: 'makkah',
    label: 'Adzan Masjidil Haram Makkah',
    desc: 'Suasana Tanah Suci Makkah',
    url: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
  },
  {
    id: 'madinah',
    label: 'Adzan Masjid Nabawi Madinah',
    desc: 'Suasana Masjid Nabawi',
    url: 'https://cdn.aladhan.com/audio/adhans/a4.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan6.mp3',
  },
  {
    id: 'chime',
    label: 'Nada Pengingat Islami',
    desc: 'Dentingan lembut offline tanpa internet',
  },
  {
    id: 'silent',
    label: 'Senyap (Popup Saja)',
    desc: 'Menampilkan popup & getar tanpa suara',
  },
];

export interface ActiveAdzanPopup {
  id: string;
  prayerKey: PrayerKey;
  prayerLabel: string;
  arabicLabel: string;
  arabicCall: string;
  timeText: string;
  locationName: string;
  isTest: boolean;
  triggeredAt: number;
}

export interface AdzanNotifierState {
  activePopup: ActiveAdzanPopup | null;
  isPlaying: boolean;
  isLoading: boolean;
  previewSoundId: AdzanSoundId | null;
  autoplayBlocked: boolean;
}

let state: AdzanNotifierState = {
  activePopup: null,
  isPlaying: false,
  isLoading: false,
  previewSoundId: null,
  autoplayBlocked: false,
};

const listeners = new Set<() => void>();
let adzanAudio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
let chimeTimer: number | null = null;
let playSeq = 0;

function emit(): void {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<AdzanNotifierState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribeAdzanState(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getAdzanState(): AdzanNotifierState {
  return state;
}

function getAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!adzanAudio) {
    adzanAudio = new Audio();
    adzanAudio.preload = 'auto';
    adzanAudio.volume = getAdzanSettings().volume;
    adzanAudio.addEventListener('playing', () => {
      setState({ isPlaying: true, isLoading: false, autoplayBlocked: false });
    });
    adzanAudio.addEventListener('pause', () => {
      setState({ isPlaying: false, isLoading: false });
    });
    adzanAudio.addEventListener('ended', () => {
      setState({ isPlaying: false, isLoading: false, previewSoundId: null });
    });
    adzanAudio.addEventListener('error', () => {
      setState({ isPlaying: false, isLoading: false, previewSoundId: null });
    });
  }
  return adzanAudio;
}

function playIslamicChime(volume: number): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.45 },
      { freq: 659.25, delay: 0.22, dur: 0.45 },
      { freq: 783.99, delay: 0.44, dur: 0.6 },
      { freq: 1046.5, delay: 0.72, dur: 0.85 },
    ];
    const gainLevel = Math.max(0.01, Math.min(1, volume)) * 0.22;
    notes.forEach((n) => {
      const start = ctx.currentTime + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainLevel, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    });
    return true;
  } catch {
    return false;
  }
}

async function openAudioCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(AUDIO_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function isAdzanAudioCached(soundId: AdzanSoundId): Promise<boolean> {
  const opt = ADZAN_SOUNDS.find((s) => s.id === soundId);
  if (!opt?.url) return true;
  const cache = await openAudioCache();
  if (!cache) return false;
  const hit = (await cache.match(opt.url)) ?? (opt.fallbackUrl ? await cache.match(opt.fallbackUrl) : null);
  return Boolean(hit);
}

export async function cacheAdzanAudio(soundId: AdzanSoundId): Promise<boolean> {
  const opt = ADZAN_SOUNDS.find((s) => s.id === soundId);
  if (!opt?.url) return true;
  const cache = await openAudioCache();
  if (!cache) return false;
  for (const candidate of [opt.url, opt.fallbackUrl].filter(Boolean) as string[]) {
    try {
      if (await cache.match(candidate)) return true;
      const res = await fetch(candidate);
      if (res.ok) {
        await cache.put(candidate, res);
        return true;
      }
    } catch {
      // try next url
    }
  }
  return false;
}

async function resolvePlayableSrc(url: string): Promise<string> {
  const cache = await openAudioCache();
  const hit = await cache?.match(url);
  if (!hit) return url;
  const blob = await hit.blob();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(blob);
  return objectUrl;
}

export function stopAdzanSound(): void {
  playSeq++;
  if (chimeTimer !== null) {
    window.clearTimeout(chimeTimer);
    chimeTimer = null;
  }
  const el = adzanAudio;
  if (el) {
    el.pause();
    try {
      el.currentTime = 0;
    } catch {
      // ignore
    }
  }
  setState({
    isPlaying: false,
    isLoading: false,
    previewSoundId: null,
    autoplayBlocked: false,
  });
}

export async function playAdzanSound(
  soundId?: AdzanSoundId,
  volumeOverride?: number,
  isPreview = false
): Promise<void> {
  const settings = getAdzanSettings();
  const targetId = soundId ?? settings.soundId;
  const volume = Math.max(0, Math.min(1, volumeOverride ?? settings.volume ?? 1));

  stopAdzanSound();
  stopAudio();

  if (targetId === 'silent') return;

  if (targetId === 'chime') {
    const played = playIslamicChime(volume);
    setState({
      isPlaying: played,
      isLoading: false,
      previewSoundId: isPreview && played ? 'chime' : null,
      autoplayBlocked: !played,
    });
    if (played) {
      chimeTimer = window.setTimeout(() => {
        setState({ isPlaying: false, previewSoundId: null });
      }, 1700);
    }
    return;
  }

  const opt = ADZAN_SOUNDS.find((s) => s.id === targetId) ?? ADZAN_SOUNDS[0];
  const el = getAudioElement();
  if (!el || !opt.url) return;

  const seq = ++playSeq;
  setState({
    isLoading: true,
    previewSoundId: isPreview ? targetId : null,
    autoplayBlocked: false,
  });

  const urls = [opt.url, opt.fallbackUrl].filter(Boolean) as string[];
  for (const rawUrl of urls) {
    if (seq !== playSeq) return;
    try {
      const src = await resolvePlayableSrc(rawUrl);
      if (seq !== playSeq) return;
      el.src = src;
      el.volume = volume;
      await el.play();
      return;
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name === 'NotAllowedError') {
        playIslamicChime(volume);
        setState({
          isPlaying: false,
          isLoading: false,
          previewSoundId: null,
          autoplayBlocked: true,
        });
        return;
      }
      // otherwise try fallback URL
    }
  }

  if (seq === playSeq) {
    playIslamicChime(volume);
    setState({
      isPlaying: false,
      isLoading: false,
      previewSoundId: null,
    });
  }
}

export function setAdzanAudioVolumeLive(vol: number): void {
  const clamped = Math.max(0, Math.min(1, vol));
  if (adzanAudio) {
    adzanAudio.volume = clamped;
  }
}

export async function togglePreviewAdzanSound(soundId: AdzanSoundId, volume: number): Promise<void> {
  if (state.previewSoundId === soundId && (state.isPlaying || state.isLoading)) {
    stopAdzanSound();
    return;
  }
  await playAdzanSound(soundId, volume, true);
}

function getArabicCall(prayerKey: PrayerKey): string {
  if (prayerKey === 'fajr') {
    return 'الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ';
  }
  return 'حَيَّ عَلَى الصَّلَاةِ • حَيَّ عَلَى الْفَلَاحِ';
}

function getNotifiedMap(dateKey: string): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(NOTIFIED_STORAGE_KEY(dateKey)) ?? '{}');
  } catch {
    return {};
  }
}

function markPrayerNotified(dateKey: string, prayerKey: PrayerKey): void {
  try {
    const map = getNotifiedMap(dateKey);
    map[prayerKey] = true;
    localStorage.setItem(NOTIFIED_STORAGE_KEY(dateKey), JSON.stringify(map));
  } catch {
    // ignore
  }
}

function sendSystemNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'pengingat-dzikir-adzan',
    });
  } catch {
    // ignore (some mobile browsers only allow SW showNotification)
  }
}

function presentAdzanPopup(payload: ActiveAdzanPopup): void {
  const settings = getAdzanSettings();
  setState({ activePopup: payload, autoplayBlocked: false });

  if (settings.vibrate) {
    navigator.vibrate?.([280, 140, 280, 140, 420]);
  }

  if (settings.browserNotification && !payload.isTest) {
    sendSystemNotification(
      `Waktu Sholat ${payload.prayerLabel} (${payload.timeText})`,
      `Telah masuk waktu ${payload.prayerLabel} untuk wilayah ${payload.locationName}.`
    );
  }

  void playAdzanSound(settings.soundId, settings.volume, false);
}

export function triggerTestAdzan(prayerKey: PrayerKey = 'dhuhr'): void {
  const loc = getStoredLocation();
  const schedule = getDailyPrayerSchedule(loc, new Date());
  const item = schedule.find((p) => p.key === prayerKey) ?? schedule[3];
  presentAdzanPopup({
    id: `test-${Date.now()}`,
    prayerKey: item.key as PrayerKey,
    prayerLabel: item.label,
    arabicLabel: item.arabicLabel,
    arabicCall: getArabicCall(item.key as PrayerKey),
    timeText: formatClock(new Date()),
    locationName: loc.name,
    isTest: true,
    triggeredAt: Date.now(),
  });
}

export function dismissAdzanPopup(): void {
  stopAdzanSound();
  setState({ activePopup: null, autoplayBlocked: false });
}

function checkPrayerArrival(): void {
  if (typeof window === 'undefined') return;
  const settings = getAdzanSettings();
  if (!settings.enabled) return;

  const now = new Date();
  const nowMs = now.getTime();
  const dateKey = toDateKey(now);
  const loc = getStoredLocation();
  const schedule = getDailyPrayerSchedule(loc, now, settings);
  const notified = getNotifiedMap(dateKey);

  for (const item of schedule) {
    if (!item.isAdzanPrayer) continue;
    const pKey = item.key as PrayerKey;
    if (!settings.prayers[pKey]) continue;
    if (notified[pKey]) continue;

    const diff = nowMs - item.time.getTime();
    // Trigger if current time is within 90 seconds after prayer time arrives
    if (diff >= 0 && diff <= 90_000) {
      markPrayerNotified(dateKey, pKey);
      presentAdzanPopup({
        id: `${dateKey}-${pKey}`,
        prayerKey: pKey,
        prayerLabel: item.label,
        arabicLabel: item.arabicLabel,
        arabicCall: getArabicCall(pKey),
        timeText: formatClock(item.time),
        locationName: loc.name,
        isTest: false,
        triggeredAt: nowMs,
      });
      break;
    }
  }
}

export function startAdzanMonitor(): () => void {
  if (typeof window === 'undefined') return () => {};
  checkPrayerArrival();

  const timer = window.setInterval(checkPrayerArrival, 1000);
  const onWake = () => {
    if (document.visibilityState === 'visible') checkPrayerArrival();
  };
  document.addEventListener('visibilitychange', onWake);
  window.addEventListener('focus', checkPrayerArrival);
  const unsubLoc = subscribeLocationChange(checkPrayerArrival);
  const unsubSet = subscribeAdzanSettings(checkPrayerArrival);

  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onWake);
    window.removeEventListener('focus', checkPrayerArrival);
    unsubLoc();
    unsubSet();
  };
}
