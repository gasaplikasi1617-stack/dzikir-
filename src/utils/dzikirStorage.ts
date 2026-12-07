import { getDzikirItems } from './dzikirTargets';
import { reportDzikirCompletion } from './misykatApi';
import { getPrayerTimes, getStoredLocation, toDateKey } from './prayerAndHijri';

const DAILY_LOG_KEY = 'dzikir_daily_log';
const PROGRESS_DATE_KEY = 'dzikir_progress_date';
const RESET_V3_KEY = 'dzikir_reset_v3';
const DURATIONS_KEY = 'dzikir_durations';
const SESSION_META_KEY = 'dzikir_session_meta';
const CHALLENGE_DUR_KEY = 'challengeDuration';
const CHALLENGE_START_KEY = 'challengeStartDateMillis';
const CHALLENGE_DAILY_KEY = 'challengeDailyCompletions';

export const MIN_DZIKIR_COMMUNITY_READ_MS = 120_000;

export type DzikirKind = 'pagi' | 'petang';

export function getDzikirActiveReadMs(
  kind: DzikirKind,
  dateKey: string = toDateKey(new Date())
): number {
  try {
    const val = Number(localStorage.getItem(`dzikir_active_read_ms:${kind}:${dateKey}`) ?? 0);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export interface DailyDzikirEntry {
  pagi: boolean;
  petang: boolean;
}

export interface DzikirDurationRecord {
  net: number;
  gross: number;
  at?: number;
}

export interface DzikirChallenge {
  duration: number;
  startMs: number;
  daily: boolean[];
}

export function showToast(title: string, subtitle = '', duration = 2000): void {
  const el = document.createElement('div');
  el.className =
    'fixed bottom-24 left-1/2 z-[80] w-[calc(100%-48px)] max-w-[380px] -translate-x-1/2 rounded-xl px-4 py-3 text-white shadow-lg transition-opacity duration-300';
  el.style.backgroundColor = 'rgba(30,58,95,0.92)';

  const p1 = document.createElement('p');
  p1.className = 'text-sm font-bold';
  p1.textContent = title;
  el.appendChild(p1);

  if (subtitle) {
    const p2 = document.createElement('p');
    p2.className = 'text-xs text-white/85';
    p2.textContent = subtitle;
    el.appendChild(p2);
  }

  document.body.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = '0';
    window.setTimeout(() => el.remove(), 300);
  }, duration);
}

export function getDzikirDailyLog(): Record<string, DailyDzikirEntry> {
  try {
    return JSON.parse(localStorage.getItem(DAILY_LOG_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function getDurationsMap(): Record<string, Partial<Record<DzikirKind, DzikirDurationRecord>>> {
  try {
    return JSON.parse(localStorage.getItem(DURATIONS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function saveDzikirDuration(kind: DzikirKind, record: DzikirDurationRecord): void {
  const map = getDurationsMap();
  const today = toDateKey(new Date());
  if (map[today]?.[kind]) return;
  map[today] = {
    ...map[today],
    [kind]: { ...record, at: record.at ?? Date.now() },
  };
  localStorage.setItem(DURATIONS_KEY, JSON.stringify(map));
}

export function getTypicalPaceSummary(kind: DzikirKind): {
  avgMinuteOfDay: number | null;
  avgNet: number;
} | null {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 29);
  const cutoffKey = toDateKey(cutoff);
  const records = Object.entries(getDurationsMap())
    .filter(([dateKey, entry]) => dateKey >= cutoffKey && entry[kind])
    .map(([, entry]) => entry[kind]!);

  if (!records.length) return null;

  const mins = records
    .filter((r) => r.at)
    .map((r) => {
      const d = new Date(r.at!);
      return d.getHours() * 60 + d.getMinutes();
    });

  return {
    avgMinuteOfDay: mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null,
    avgNet: records.reduce((a, b) => a + b.net, 0) / records.length,
  };
}

export function getDurationStats(days: number): {
  pagi: { count: number; avg: number; best: number } | null;
  petang: { count: number; avg: number; best: number } | null;
} {
  const map = getDurationsMap();
  const start = new Date();
  start.setDate(start.getDate() - days + 1);
  const startKey = toDateKey(start);

  const calc = (kind: DzikirKind) => {
    const nets = Object.entries(map)
      .filter(([dateKey, entry]) => dateKey >= startKey && entry[kind])
      .map(([, entry]) => entry[kind]!.net);
    if (!nets.length) return null;
    return {
      count: nets.length,
      avg: nets.reduce((a, b) => a + b, 0) / nets.length,
      best: Math.min(...nets),
    };
  };

  return { pagi: calc('pagi'), petang: calc('petang') };
}

function resetDailyTempProgress(todayKey: string): void {
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && /^Dzikir (Pagi|Petang)_(progress_\d+|last_index|timer)$/.test(k)) {
      keysToRemove.push(k);
    }
  }
  keysToRemove.forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem('dzikir_pagi_progress_ratio');
  localStorage.removeItem('dzikir_petang_progress_ratio');
  localStorage.setItem(PROGRESS_DATE_KEY, todayKey);
}

export function ensureTodayProgressFresh(): void {
  const todayKey = toDateKey(new Date());
  if (!localStorage.getItem(RESET_V3_KEY)) {
    localStorage.setItem(RESET_V3_KEY, '1');
    if (localStorage.getItem(PROGRESS_DATE_KEY) !== todayKey) {
      resetDailyTempProgress(todayKey);
    }
    return;
  }
  if (localStorage.getItem(PROGRESS_DATE_KEY) !== todayKey) {
    resetDailyTempProgress(todayKey);
  }
}

export function hasResumedProgress(title: 'Dzikir Pagi' | 'Dzikir Petang'): boolean {
  const lastIdx = Number(localStorage.getItem(`${title}_last_index`) ?? 0);
  if (lastIdx > 0) return true;
  const items = getDzikirItems(title === 'Dzikir Pagi' ? 'pagi' : 'petang');
  return items.some((_, idx) => Number(localStorage.getItem(`${title}_progress_${idx}`) ?? 0) > 0);
}

export function getDzikirProgressRatio(title: 'Dzikir Pagi' | 'Dzikir Petang'): number {
  const items = getDzikirItems(title === 'Dzikir Pagi' ? 'pagi' : 'petang');
  if (!items.length) return 0;
  const doneCount = items.filter(
    (item, idx) => Number(localStorage.getItem(`${title}_progress_${idx}`) ?? 0) >= item.repeat
  ).length;
  return doneCount / items.length;
}

function isInPrayerWindow(kind: DzikirKind, date: Date): boolean | null {
  try {
    const loc = getStoredLocation();
    const times = getPrayerTimes(loc.lat, loc.lng, date);
    const [start, end] =
      kind === 'pagi' ? [times.fajr, times.sunrise] : [times.asr, times.maghrib];
    return date >= start && date <= end;
  } catch {
    return null;
  }
}

function saveSessionMeta(dateKey: string, kind: DzikirKind, source: string): void {
  try {
    const meta = JSON.parse(localStorage.getItem(SESSION_META_KEY) ?? '{}');
    meta[dateKey] = {
      ...meta[dateKey],
      [kind]: { source, inWindow: isInPrayerWindow(kind, new Date()) },
    };
    const recentKeys = Object.keys(meta).sort().slice(-14);
    const trimmed = Object.fromEntries(recentKeys.map((k) => [k, meta[k]]));
    localStorage.setItem(SESSION_META_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

let activeSource: string | null = null;

function markKindDoneIfComplete(kind: DzikirKind, ratio: number): void {
  if (ratio < 1) return;
  const log = getDzikirDailyLog();
  const today = toDateKey(new Date());
  const cur = log[today] ?? { pagi: false, petang: false };
  if (!cur[kind]) {
    log[today] = { ...cur, [kind]: true };
    localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(log));
    saveSessionMeta(today, kind, activeSource ?? 'app');
  }
  if (getDzikirActiveReadMs(kind, today) >= MIN_DZIKIR_COMMUNITY_READ_MS) {
    void reportDzikirCompletion(kind, today);
  }
}

function updateDailyRecap(dateKey: string, pagiRatio: number, petangRatio: number): void {
  try {
    const key = `daily_recap:${dateKey}`;
    const recap = JSON.parse(localStorage.getItem(key) ?? '{}');
    recap.dzikir = {
      ...(recap.dzikir ?? {}),
      pagiProgress: pagiRatio,
      petangProgress: petangRatio,
    };
    localStorage.setItem(key, JSON.stringify(recap));
  } catch {
    // ignore
  }
}

function checkChallengeToday(): number | null {
  const entry = getDzikirDailyLog()[toDateKey(new Date())];
  if (!entry?.pagi || !entry?.petang) return null;
  const dur = Number(localStorage.getItem(CHALLENGE_DUR_KEY));
  const start = Number(localStorage.getItem(CHALLENGE_START_KEY));
  if (!dur || !start) return null;
  const dayIdx = Math.floor((Date.now() - start) / 864e5);
  if (dayIdx < 0 || dayIdx >= dur) return null;
  let arr: string[] = [];
  try {
    arr = JSON.parse(localStorage.getItem(CHALLENGE_DAILY_KEY) ?? '[]');
  } catch {
    arr = [];
  }
  while (arr.length < dur) arr.push('0');
  if (arr[dayIdx] === '1') return null;
  arr[dayIdx] = '1';
  localStorage.setItem(CHALLENGE_DAILY_KEY, JSON.stringify(arr.slice(0, dur)));
  return dayIdx + 1;
}

export function syncTodayDzikirProgress(): {
  pagi: number;
  petang: number;
  challengeDay: number | null;
} {
  ensureTodayProgressFresh();
  const today = toDateKey(new Date());
  const pagi = getDzikirProgressRatio('Dzikir Pagi');
  const petang = getDzikirProgressRatio('Dzikir Petang');
  updateDailyRecap(today, pagi, petang);
  markKindDoneIfComplete('pagi', pagi);
  markKindDoneIfComplete('petang', petang);
  const todayLog = getDzikirDailyLog()[today];
  if (todayLog?.pagi && getDzikirActiveReadMs('pagi', today) >= MIN_DZIKIR_COMMUNITY_READ_MS) {
    void reportDzikirCompletion('pagi', today);
  }
  if (todayLog?.petang && getDzikirActiveReadMs('petang', today) >= MIN_DZIKIR_COMMUNITY_READ_MS) {
    void reportDzikirCompletion('petang', today);
  }
  const challengeDay = checkChallengeToday();
  return { pagi, petang, challengeDay };
}

export function markOutsideCompleted(kind: DzikirKind): {
  pagi: number;
  petang: number;
  challengeDay: number | null;
} {
  ensureTodayProgressFresh();
  const title = kind === 'pagi' ? 'Dzikir Pagi' : 'Dzikir Petang';
  const items = getDzikirItems(kind);
  items.forEach((item, idx) => {
    localStorage.setItem(`${title}_progress_${idx}`, String(item.repeat));
  });
  localStorage.setItem(`${title}_last_index`, String(items.length - 1));
  activeSource = 'outside';
  try {
    return syncTodayDzikirProgress();
  } finally {
    activeSource = null;
  }
}

export function togglePastDateDzikir(dateKey: string, kind: DzikirKind, done: boolean): void {
  const log = getDzikirDailyLog();
  log[dateKey] = {
    ...(log[dateKey] ?? { pagi: false, petang: false }),
    [kind]: done,
  };
  if (!log[dateKey].pagi && !log[dateKey].petang) {
    delete log[dateKey];
  }
  localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(log));

  try {
    const key = `daily_recap:${dateKey}`;
    const recap = JSON.parse(localStorage.getItem(key) ?? '{}');
    recap.dzikir = {
      ...(recap.dzikir ?? {}),
      [`${kind}Progress`]: done ? 1 : 0,
    };
    localStorage.setItem(key, JSON.stringify(recap));
  } catch {
    // ignore
  }
}

export function getDzikirStreak(log: Record<string, DailyDzikirEntry>): {
  current: number;
  longest: number;
  totalDays: number;
} {
  const fullDates = new Set(
    Object.entries(log)
      .filter(([, entry]) => entry.pagi && entry.petang)
      .map(([dateKey]) => dateKey)
  );

  let current = 0;
  const cursor = new Date();
  if (!fullDates.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (fullDates.has(toDateKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const sorted = [...fullDates].sort();
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const dateKey of sorted) {
    const d = new Date(`${dateKey}T00:00`);
    run = prev && d.getTime() - prev.getTime() === 864e5 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = d;
  }

  return { current, longest, totalDays: fullDates.size };
}

export function getLast7DaysState(
  log: Record<string, DailyDzikirEntry>
): Array<{ date: Date; state: 'full' | 'half' | 'none' }> {
  const list: Array<{ date: Date; state: 'full' | 'half' | 'none' }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const entry = log[toDateKey(d)];
    const state =
      entry?.pagi && entry?.petang ? 'full' : entry?.pagi || entry?.petang ? 'half' : 'none';
    list.push({ date: d, state });
  }
  return list;
}

// Challenge / Misi Dzikir storage
export function getDzikirChallenge(): DzikirChallenge | null {
  try {
    const duration = Number(localStorage.getItem(CHALLENGE_DUR_KEY));
    const startMs = Number(localStorage.getItem(CHALLENGE_START_KEY));
    if (!duration || !startMs) return null;
    const dailyRaw: string[] = JSON.parse(localStorage.getItem(CHALLENGE_DAILY_KEY) ?? '[]');
    const daily = dailyRaw.map((x) => x === '1');
    while (daily.length < duration) daily.push(false);
    return { duration, startMs, daily: daily.slice(0, duration) };
  } catch {
    return null;
  }
}

function saveDzikirChallenge(c: DzikirChallenge): void {
  localStorage.setItem(CHALLENGE_DUR_KEY, String(c.duration));
  localStorage.setItem(CHALLENGE_START_KEY, String(c.startMs));
  localStorage.setItem(CHALLENGE_DAILY_KEY, JSON.stringify(c.daily.map((x) => (x ? '1' : '0'))));
}

export function registerDzikirChallenge(duration: number, startDate: Date): DzikirChallenge {
  const startMs = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate()
  ).getTime();
  const c: DzikirChallenge = {
    duration,
    startMs,
    daily: Array.from({ length: duration }, () => false),
  };
  saveDzikirChallenge(c);
  return c;
}

export function updateDzikirChallengeDuration(duration: number): DzikirChallenge | null {
  const cur = getDzikirChallenge();
  if (!cur || cur.duration === duration) return cur;
  const daily = [...cur.daily];
  while (daily.length < duration) daily.push(false);
  const next = { ...cur, duration, daily: daily.slice(0, duration) };
  saveDzikirChallenge(next);
  return next;
}

export function cancelDzikirChallenge(): void {
  localStorage.removeItem(CHALLENGE_DUR_KEY);
  localStorage.removeItem(CHALLENGE_START_KEY);
  localStorage.removeItem(CHALLENGE_DAILY_KEY);
}

export function getChallengeDayIndex(c: DzikirChallenge): number {
  return Math.floor((Date.now() - c.startMs) / 864e5);
}

export function syncDzikirChallenge(): {
  challenge: DzikirChallenge | null;
  newToday: number | null;
} {
  const c = getDzikirChallenge();
  if (!c) return { challenge: null, newToday: null };
  const log = getDzikirDailyLog();
  const dayIdx = getChallengeDayIndex(c);
  const limit = Math.min(dayIdx, c.duration - 1);
  let dirty = false;
  let newToday: number | null = null;

  for (let i = 0; i <= limit; i++) {
    const d = new Date(c.startMs + i * 864e5);
    const entry = log[toDateKey(d)];
    const done = !!(entry?.pagi && entry?.petang);
    if (i === dayIdx) {
      if (done !== c.daily[i]) {
        c.daily[i] = done;
        dirty = true;
        if (done) newToday = i + 1;
      }
    } else if (done && !c.daily[i]) {
      c.daily[i] = true;
      dirty = true;
    }
  }

  if (dirty) saveDzikirChallenge(c);
  return { challenge: c, newToday };
}
