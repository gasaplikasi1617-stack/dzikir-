import { normalizeReciterId, type ReciterId } from '../data/audioRecitations';
import { toDateKey } from './prayerAndHijri';

export interface QuranLastRead {
  surahNumber: number;
  surahName: string;
  surahArabic: string;
  ayatNumber: number;
  updatedAt: number;
}

export interface QuranBookmark {
  id: string;
  surahNumber: number;
  surahName: string;
  ayatNumber: number;
  arabicSnippet: string;
  translationSnippet: string;
  createdAt: number;
}

export interface QuranReminderSettings {
  enabled: boolean;
  time: string; // HH:mm
  targetAyahs: number;
  fridayKahfi: boolean;
  browserNotification: boolean;
}

export interface QuranReaderPrefs {
  fontSize: number;
  fontFamily: 'uthmani' | 'amiri' | 'naskh';
  viewMode: 'ayah' | 'mushaf';
  showLatin: boolean;
  showTranslation: boolean;
  reciterId: ReciterId;
  nightMode: boolean;
  autoScrollFollow: boolean;
}

export interface ActiveTilawahReminder {
  id: string;
  title: string;
  subtitle: string;
  targetPath: string;
  ctaLabel: string;
  isFridayKahfi: boolean;
  isTest: boolean;
}

const LAST_READ_KEY = 'quran_last_read_v1';
const BOOKMARKS_KEY = 'quran_bookmarks_v1';
const REMINDER_KEY = 'quran_reminder_v1';
const PREFS_KEY = 'quran_reader_prefs_v1';
const DAILY_PROGRESS_KEY = 'quran_daily_progress_v1';
const NOTIFIED_DAILY_KEY = 'quran_notified_daily_v1';
const NOTIFIED_KAHFI_KEY = 'quran_notified_kahfi_v1';

export const DEFAULT_QURAN_REMINDER: QuranReminderSettings = {
  enabled: false,
  time: '20:00',
  targetAyahs: 10,
  fridayKahfi: true,
  browserNotification: true,
};

export const DEFAULT_READER_PREFS: QuranReaderPrefs = {
  fontSize: 28,
  fontFamily: 'uthmani',
  viewMode: 'ayah',
  showLatin: true,
  showTranslation: true,
  reciterId: 7,
  nightMode: false,
  autoScrollFollow: true,
};

const quranListeners = new Set<() => void>();
const reminderPopupListeners = new Set<() => void>();
let activeReminderPopup: ActiveTilawahReminder | null = null;

function emitQuranChange(): void {
  quranListeners.forEach((fn) => fn());
}

function emitReminderPopup(): void {
  reminderPopupListeners.forEach((fn) => fn());
}

export function subscribeQuranState(fn: () => void): () => void {
  quranListeners.add(fn);
  return () => {
    quranListeners.delete(fn);
  };
}

export function subscribeTilawahReminderPopup(fn: () => void): () => void {
  reminderPopupListeners.add(fn);
  return () => {
    reminderPopupListeners.delete(fn);
  };
}

export function getActiveTilawahReminder(): ActiveTilawahReminder | null {
  return activeReminderPopup;
}

export function dismissTilawahReminderPopup(): void {
  activeReminderPopup = null;
  emitReminderPopup();
}

export function getLastRead(): QuranLastRead | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_READ_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuranLastRead>;
    if (typeof parsed.surahNumber === 'number' && typeof parsed.ayatNumber === 'number') {
      return {
        surahNumber: parsed.surahNumber,
        surahName: parsed.surahName ?? `Surah ${parsed.surahNumber}`,
        surahArabic: parsed.surahArabic ?? '',
        ayatNumber: parsed.ayatNumber,
        updatedAt: parsed.updatedAt ?? Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveLastRead(entry: Omit<QuranLastRead, 'updatedAt'>): void {
  try {
    const payload: QuranLastRead = { ...entry, updatedAt: Date.now() };
    localStorage.setItem(LAST_READ_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  emitQuranChange();
}

export function getBookmarks(): QuranBookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuranBookmark[]) : [];
  } catch {
    return [];
  }
}

export function isAyatBookmarked(surahNumber: number, ayatNumber: number): boolean {
  const id = `${surahNumber}:${ayatNumber}`;
  return getBookmarks().some((b) => b.id === id);
}

export function toggleBookmark(input: {
  surahNumber: number;
  surahName: string;
  ayatNumber: number;
  arabicText: string;
  translationText: string;
}): boolean {
  const id = `${input.surahNumber}:${input.ayatNumber}`;
  const current = getBookmarks();
  const exists = current.some((b) => b.id === id);
  let next: QuranBookmark[];
  if (exists) {
    next = current.filter((b) => b.id !== id);
  } else {
    const cleanArabic =
      input.arabicText.length > 90 ? `${input.arabicText.slice(0, 90)}…` : input.arabicText;
    const cleanTrans =
      input.translationText.length > 110
        ? `${input.translationText.slice(0, 110)}…`
        : input.translationText;
    next = [
      {
        id,
        surahNumber: input.surahNumber,
        surahName: input.surahName,
        ayatNumber: input.ayatNumber,
        arabicSnippet: cleanArabic,
        translationSnippet: cleanTrans,
        createdAt: Date.now(),
      },
      ...current,
    ];
  }
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitQuranChange();
  return !exists;
}

export function removeBookmark(id: string): void {
  const next = getBookmarks().filter((b) => b.id !== id);
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitQuranChange();
}

export function getQuranReminderSettings(): QuranReminderSettings {
  if (typeof window === 'undefined') return DEFAULT_QURAN_REMINDER;
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    if (!raw) return DEFAULT_QURAN_REMINDER;
    const parsed = JSON.parse(raw) as Partial<QuranReminderSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_QURAN_REMINDER.enabled,
      time: /^\d{2}:\d{2}$/.test(parsed.time ?? '') ? parsed.time! : DEFAULT_QURAN_REMINDER.time,
      targetAyahs:
        typeof parsed.targetAyahs === 'number' && parsed.targetAyahs >= 1
          ? Math.min(200, Math.round(parsed.targetAyahs))
          : DEFAULT_QURAN_REMINDER.targetAyahs,
      fridayKahfi:
        typeof parsed.fridayKahfi === 'boolean'
          ? parsed.fridayKahfi
          : DEFAULT_QURAN_REMINDER.fridayKahfi,
      browserNotification:
        typeof parsed.browserNotification === 'boolean'
          ? parsed.browserNotification
          : DEFAULT_QURAN_REMINDER.browserNotification,
    };
  } catch {
    return DEFAULT_QURAN_REMINDER;
  }
}

export function saveQuranReminderSettings(next: QuranReminderSettings): void {
  try {
    localStorage.setItem(REMINDER_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitQuranChange();
}

export function getQuranReaderPrefs(): QuranReaderPrefs {
  if (typeof window === 'undefined') return DEFAULT_READER_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<QuranReaderPrefs> & { qariId?: unknown };
    return {
      fontSize:
        typeof parsed.fontSize === 'number'
          ? Math.max(20, Math.min(40, parsed.fontSize))
          : DEFAULT_READER_PREFS.fontSize,
      fontFamily:
        parsed.fontFamily === 'amiri' || parsed.fontFamily === 'naskh'
          ? parsed.fontFamily
          : 'uthmani',
      viewMode: parsed.viewMode === 'mushaf' ? 'mushaf' : 'ayah',
      showLatin:
        typeof parsed.showLatin === 'boolean' ? parsed.showLatin : DEFAULT_READER_PREFS.showLatin,
      showTranslation:
        typeof parsed.showTranslation === 'boolean'
          ? parsed.showTranslation
          : DEFAULT_READER_PREFS.showTranslation,
      reciterId: normalizeReciterId(parsed.reciterId ?? parsed.qariId),
      nightMode:
        typeof parsed.nightMode === 'boolean' ? parsed.nightMode : DEFAULT_READER_PREFS.nightMode,
      autoScrollFollow:
        typeof parsed.autoScrollFollow === 'boolean'
          ? parsed.autoScrollFollow
          : DEFAULT_READER_PREFS.autoScrollFollow,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function saveQuranReaderPrefs(next: QuranReaderPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitQuranChange();
}

export function getTodayTilawahCount(date = new Date()): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(DAILY_PROGRESS_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return map[toDateKey(date)] ?? 0;
  } catch {
    return 0;
  }
}

export function recordTilawahAyahRead(count = 1): void {
  if (typeof window === 'undefined') return;
  const key = toDateKey(new Date());
  try {
    const raw = localStorage.getItem(DAILY_PROGRESS_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    map[key] = (map[key] ?? 0) + count;
    localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  emitQuranChange();
}

function playGentleTilawahChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') void ctx.resume();
    const notes = [
      { freq: 587.33, delay: 0, dur: 0.35 },
      { freq: 783.99, delay: 0.18, dur: 0.45 },
      { freq: 880, delay: 0.38, dur: 0.7 },
    ];
    notes.forEach((n) => {
      const start = ctx.currentTime + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    });
  } catch {
    // ignore
  }
}

async function sendTilawahSystemNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'pengingat-tilawah-quran',
    renotify: true,
    vibrate: [200, 100, 200],
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // fallback
  }

  try {
    new Notification(title, options);
  } catch {
    // ignore
  }
}

function presentTilawahReminder(payload: ActiveTilawahReminder): void {
  const settings = getQuranReminderSettings();
  activeReminderPopup = payload;
  emitReminderPopup();
  navigator.vibrate?.([180, 90, 180]);
  playGentleTilawahChime();

  if (settings.browserNotification) {
    void sendTilawahSystemNotification(payload.title, payload.subtitle);
  }
}

export function triggerTestTilawahReminder(): void {
  const lastRead = getLastRead();
  const targetPath = lastRead
    ? `/alquran/${lastRead.surahNumber}?ayat=${lastRead.ayatNumber}`
    : '/alquran';
  const subtitle = lastRead
    ? `Lanjutkan tilawah Anda dari QS. ${lastRead.surahName} ayat ${lastRead.ayatNumber}.`
    : 'Luangkan beberapa menit untuk membaca ayat suci Al-Qur’an hari ini.';

  presentTilawahReminder({
    id: `tilawah-test-${Date.now()}`,
    title: 'Pengingat Baca Al-Qur’an',
    subtitle,
    targetPath,
    ctaLabel: lastRead ? `Lanjut ${lastRead.surahName}:${lastRead.ayatNumber}` : 'Buka Al-Qur’an',
    isFridayKahfi: false,
    isTest: true,
  });
}

function checkTilawahReminder(): void {
  if (typeof window === 'undefined') return;
  const settings = getQuranReminderSettings();
  if (!settings.enabled) return;

  const now = new Date();
  const dateKey = toDateKey(now);

  // 1. Daily scheduled reminder
  const [hh, mm] = settings.time.split(':').map(Number);
  if (Number.isFinite(hh) && Number.isFinite(mm)) {
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    const diff = now.getTime() - target.getTime();
    if (diff >= 0 && diff <= 5 * 60_000) {
      try {
        if (localStorage.getItem(NOTIFIED_DAILY_KEY) !== dateKey) {
          localStorage.setItem(NOTIFIED_DAILY_KEY, dateKey);
          const lastRead = getLastRead();
          const readToday = getTodayTilawahCount(now);
          const remaining = Math.max(0, settings.targetAyahs - readToday);
          const targetPath = lastRead
            ? `/alquran/${lastRead.surahNumber}?ayat=${lastRead.ayatNumber}`
            : '/alquran';
          presentTilawahReminder({
            id: `daily-${dateKey}`,
            title: `Waktunya Tilawah Al-Qur’an (${settings.time})`,
            subtitle:
              remaining > 0
                ? `Target hari ini: ${remaining} ayat lagi${
                    lastRead ? ` · Terakhir di ${lastRead.surahName} ayat ${lastRead.ayatNumber}` : ''
                  }.`
                : `MasyaAllah, target ${settings.targetAyahs} ayat hari ini tercapai. Yuk tambah keberkahannya.`,
            targetPath,
            ctaLabel: lastRead ? 'Lanjut Baca' : 'Mulai Tilawah',
            isFridayKahfi: false,
            isTest: false,
          });
          return;
        }
      } catch {
        // ignore
      }
    }
  }

  // 2. Friday Surah Al-Kahfi reminder (once on Friday after 09:00)
  if (settings.fridayKahfi && now.getDay() === 5 && now.getHours() >= 9) {
    try {
      if (localStorage.getItem(NOTIFIED_KAHFI_KEY) !== dateKey) {
        localStorage.setItem(NOTIFIED_KAHFI_KEY, dateKey);
        presentTilawahReminder({
          id: `kahfi-${dateKey}`,
          title: 'Sunnah Jumat: Baca Surah Al-Kahfi',
          subtitle:
            'Barangsiapa membaca Surah Al-Kahfi pada hari Jumat, Allah menyinarinya dengan cahaya di antara dua Jumat.',
          targetPath: '/alquran/18',
          ctaLabel: 'Baca Al-Kahfi',
          isFridayKahfi: true,
          isTest: false,
        });
      }
    } catch {
      // ignore
    }
  }
}

export function startTilawahReminderMonitor(): () => void {
  if (typeof window === 'undefined') return () => {};
  checkTilawahReminder();
  const timer = window.setInterval(checkTilawahReminder, 15_000);
  const onFocus = () => checkTilawahReminder();
  window.addEventListener('focus', onFocus);
  const unsub = subscribeQuranState(checkTilawahReminder);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', onFocus);
    unsub();
  };
}
