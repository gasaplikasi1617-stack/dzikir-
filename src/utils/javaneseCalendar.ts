export type PasaranName = 'Legi' | 'Pahing' | 'Pon' | 'Wage' | 'Kliwon';

export interface PasaranTheme {
  name: PasaranName;
  neptu: number;
  bg: string;
  border: string;
  text: string;
  subtext: string;
  accent: string;
}

export interface JavaneseDateInfo {
  dayIndex: number;
  dayName: string;
  pasaran: PasaranName;
  weton: string;
  neptu: number;
  wuku: string;
  javaneseDay: number;
  javaneseMonth: number;
  javaneseMonthName: string;
  javaneseYear: number;
  winduYearName: string;
  formattedDate: string;
  theme: PasaranTheme;
}

export interface WetonReminderConfig {
  enabled: boolean;
  dayIndex: number; // 0=Minggu .. 6=Sabtu
  pasaran: PasaranName;
  notifyBeforeDays: 0 | 1 | 3;
  updatedAt: number;
}

export const JAVANESE_DAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const JAVANESE_DAY_SHORT = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

const DAY_NEPTU = [5, 4, 3, 7, 8, 6, 9] as const;

// Urutan Pancawara (Pasaran)
const PASARAN_LIST: PasaranName[] = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];

// Palet warna cerah modern (soft luminous wash + accent tegas, tidak ngeblok gelap)
export const PASARAN_THEMES: Record<PasaranName, PasaranTheme> = {
  Legi: {
    name: 'Legi',
    neptu: 5,
    bg: '#EFF6FF',
    border: '#BFDBFE',
    text: '#1E3A8A',
    subtext: '#0284C7',
    accent: '#0EA5E9',
  },
  Pahing: {
    name: 'Pahing',
    neptu: 9,
    bg: '#FFF1F2',
    border: '#FECDD3',
    text: '#9F1239',
    subtext: '#E11D48',
    accent: '#F43F5E',
  },
  Pon: {
    name: 'Pon',
    neptu: 7,
    bg: '#FEFCE8',
    border: '#FDE047',
    text: '#854D0E',
    subtext: '#B45309',
    accent: '#EAB308',
  },
  Wage: {
    name: 'Wage',
    neptu: 4,
    bg: '#F5F3FF',
    border: '#DDD6FE',
    text: '#4C1D95',
    subtext: '#6D28D9',
    accent: '#8B5CF6',
  },
  Kliwon: {
    name: 'Kliwon',
    neptu: 8,
    bg: '#ECFDF5',
    border: '#A7F3D0',
    text: '#065F46',
    subtext: '#059669',
    accent: '#10B981',
  },
};

export const PASARAN_ORDER: PasaranTheme[] = PASARAN_LIST.map((name) => PASARAN_THEMES[name]);

const WUKU_LIST = [
  'Sinta',
  'Landep',
  'Wukir',
  'Kurantil',
  'Tolu',
  'Gumbreg',
  'Warigalit',
  'Warigagung',
  'Julungwangi',
  'Sungsang',
  'Galungan',
  'Kuningan',
  'Langkir',
  'Mandasiya',
  'Julungpujut',
  'Pahang',
  'Kuruwelut',
  'Marakeh',
  'Tambir',
  'Medangkungan',
  'Maktal',
  'Wuye',
  'Manahil',
  'Prangbakat',
  'Bala',
  'Wugu',
  'Wayang',
  'Kulawu',
  'Dukut',
  'Watugunung',
] as const;

const JAVANESE_MONTHS = [
  'Sura',
  'Sapar',
  'Mulud',
  'Bakda Mulud',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rejeb',
  'Ruwah',
  'Pasa',
  'Sawal',
  'Sela',
  'Besar',
] as const;

const WINDU_YEARS = ['Alip', 'Ehe', 'Jimawal', 'Je', 'Dal', 'Be', 'Wawu', 'Jimakir'] as const;
// Kurup Asapon (berlaku sejak 1 Sura 1867 Alip = 24 Maret 1936 M): tahun wuntu (355 hari) adalah Ehe, Dal, Jimakir
const WUNTU_WINDU_INDEXES = new Set([1, 4, 7]);

const MS_PER_DAY = 86_400_000;
// Anchor 17 Agustus 1945 = Jumat Legi (pasaran index 0)
const PASARAN_EPOCH_UTC_DAYS = Math.floor(Date.UTC(1945, 7, 17) / MS_PER_DAY);
// Anchor 6 Desember 2026 (Minggu Pahing) = hari ke-1 Wuku Gumbreg (index 5)
const WUKU_GUMBREG_START_UTC_DAYS = Math.floor(Date.UTC(2026, 11, 6) / MS_PER_DAY);
// Epoch Kurup Asapon: 1 Sura 1867 (Alip) = 24 Maret 1936 M
const ASAPON_EPOCH_YEAR = 1867;
const ASAPON_EPOCH_UTC_DAYS = Math.floor(Date.UTC(1936, 2, 24) / MS_PER_DAY);

const WETON_STORAGE_KEY = 'dz_weton_reminder_v1';
const wetonListeners = new Set<() => void>();

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function getJavaneseYearLength(jYear: number): number {
  const winduIdx = mod(jYear - ASAPON_EPOCH_YEAR, 8);
  return WUNTU_WINDU_INDEXES.has(winduIdx) ? 355 : 354;
}

function getJavaneseMonthLength(monthIndex0: number, isWuntu: boolean): number {
  if (monthIndex0 === 11) return isWuntu ? 30 : 29;
  return monthIndex0 % 2 === 0 ? 30 : 29;
}

function computeSultanAgungDate(utcDays: number): {
  day: number;
  month: number;
  monthName: string;
  year: number;
  winduYearName: string;
} {
  let diffDays = utcDays - ASAPON_EPOCH_UTC_DAYS;
  let jYear = ASAPON_EPOCH_YEAR;

  if (diffDays >= 0) {
    while (true) {
      const yLen = getJavaneseYearLength(jYear);
      if (diffDays < yLen) break;
      diffDays -= yLen;
      jYear++;
    }
  } else {
    while (diffDays < 0) {
      jYear--;
      diffDays += getJavaneseYearLength(jYear);
    }
  }

  const winduIdx = mod(jYear - ASAPON_EPOCH_YEAR, 8);
  const isWuntu = WUNTU_WINDU_INDEXES.has(winduIdx);

  let monthIdx = 0;
  while (monthIdx < 11) {
    const mLen = getJavaneseMonthLength(monthIdx, isWuntu);
    if (diffDays < mLen) break;
    diffDays -= mLen;
    monthIdx++;
  }

  const jDay = diffDays + 1;
  const jMonth = monthIdx + 1;
  return {
    day: jDay,
    month: jMonth,
    monthName: JAVANESE_MONTHS[monthIdx],
    year: jYear,
    winduYearName: WINDU_YEARS[winduIdx],
  };
}

export function getJavaneseDateInfo(date: Date = new Date()): JavaneseDateInfo {
  const utcDays = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY);
  const dow = date.getDay();
  const dayName = JAVANESE_DAY_NAMES[dow];

  const pasaranIdx = mod(utcDays - PASARAN_EPOCH_UTC_DAYS, 5);
  const pasaran = PASARAN_LIST[pasaranIdx];
  const theme = PASARAN_THEMES[pasaran];
  const neptu = DAY_NEPTU[dow] + theme.neptu;

  const wukuDiffDays = utcDays - WUKU_GUMBREG_START_UTC_DAYS;
  const wukuOffsetWeeks = Math.floor(wukuDiffDays / 7);
  const wuku = WUKU_LIST[mod(5 + wukuOffsetWeeks, 30)];

  const jCal = computeSultanAgungDate(utcDays);

  return {
    dayIndex: dow,
    dayName,
    pasaran,
    weton: `${dayName} ${pasaran}`,
    neptu,
    wuku,
    javaneseDay: jCal.day,
    javaneseMonth: jCal.month,
    javaneseMonthName: jCal.monthName,
    javaneseYear: jCal.year,
    winduYearName: jCal.winduYearName,
    formattedDate: `${jCal.day} ${jCal.monthName} ${jCal.year} ${jCal.winduYearName}`,
    theme,
  };
}

export function getJavaneseMonthSpan(year: number, monthIndex0: number): string {
  const first = getJavaneseDateInfo(new Date(year, monthIndex0, 1));
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const last = getJavaneseDateInfo(new Date(year, monthIndex0, lastDay));

  if (first.javaneseMonth === last.javaneseMonth && first.javaneseYear === last.javaneseYear) {
    return `${first.javaneseMonthName} ${first.javaneseYear} ${first.winduYearName}`;
  }
  if (first.javaneseYear === last.javaneseYear) {
    return `${first.javaneseMonthName} – ${last.javaneseMonthName} ${first.javaneseYear} ${first.winduYearName}`;
  }
  return `${first.javaneseMonthName} ${first.javaneseYear} – ${last.javaneseMonthName} ${last.javaneseYear}`;
}

export function getWetonNeptu(dayIndex: number, pasaran: PasaranName): number {
  const d = DAY_NEPTU[mod(dayIndex, 7)] ?? 5;
  return d + PASARAN_THEMES[pasaran].neptu;
}

export function formatWetonName(dayIndex: number, pasaran: PasaranName): string {
  const day = JAVANESE_DAY_NAMES[mod(dayIndex, 7)] ?? 'Minggu';
  return `${day} ${pasaran}`;
}

export function matchesWeton(date: Date, dayIndex: number, pasaran: PasaranName): boolean {
  const info = getJavaneseDateInfo(date);
  return info.dayIndex === dayIndex && info.pasaran === pasaran;
}

export function getNextWetonOccurrence(
  dayIndex: number,
  pasaran: PasaranName,
  fromDate: Date = new Date()
): { date: Date; daysAhead: number; info: JavaneseDateInfo } {
  const base = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  for (let offset = 0; offset < 36; offset++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
    const info = getJavaneseDateInfo(candidate);
    if (info.dayIndex === dayIndex && info.pasaran === pasaran) {
      return { date: candidate, daysAhead: offset, info };
    }
  }
  const fallback = getJavaneseDateInfo(base);
  return { date: base, daysAhead: 0, info: fallback };
}

export function getWetonReminder(): WetonReminderConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WETON_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WetonReminderConfig>;
    if (!parsed || typeof parsed !== 'object' || parsed.enabled === false) return null;
    const dayIndex =
      typeof parsed.dayIndex === 'number' && parsed.dayIndex >= 0 && parsed.dayIndex <= 6
        ? Math.floor(parsed.dayIndex)
        : 2; // Selasa default
    const pasaran: PasaranName = PASARAN_LIST.includes(parsed.pasaran as PasaranName)
      ? (parsed.pasaran as PasaranName)
      : 'Kliwon';
    const notifyBeforeDays: 0 | 1 | 3 =
      parsed.notifyBeforeDays === 0 || parsed.notifyBeforeDays === 1 || parsed.notifyBeforeDays === 3
        ? parsed.notifyBeforeDays
        : 1;
    return {
      enabled: true,
      dayIndex,
      pasaran,
      notifyBeforeDays,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveWetonReminder(config: Omit<WetonReminderConfig, 'updatedAt'>): WetonReminderConfig {
  const full: WetonReminderConfig = {
    ...config,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(WETON_STORAGE_KEY, JSON.stringify(full));
  } catch {
    // ignore
  }
  wetonListeners.forEach((fn) => fn());
  return full;
}

export function clearWetonReminder(): void {
  try {
    localStorage.removeItem(WETON_STORAGE_KEY);
  } catch {
    // ignore
  }
  wetonListeners.forEach((fn) => fn());
}

export function subscribeWetonReminder(fn: () => void): () => void {
  wetonListeners.add(fn);
  return () => {
    wetonListeners.delete(fn);
  };
}
