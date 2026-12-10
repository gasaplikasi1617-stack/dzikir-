export type PasaranName = 'Legi' | 'Pahing' | 'Pon' | 'Wage' | 'Kliwon';

export interface PasaranTheme {
  name: PasaranName;
  neptu: number;
  bg: string;
  text: string;
  subtext: string;
  legendLabel: string;
}

export interface JavaneseDateInfo {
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

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
const DAY_NEPTU = [5, 4, 3, 7, 8, 6, 9] as const;

// Urutan Pancawara (Pasaran)
const PASARAN_LIST: PasaranName[] = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];

export const PASARAN_THEMES: Record<PasaranName, PasaranTheme> = {
  Legi: {
    name: 'Legi',
    neptu: 5,
    bg: '#0369A1',
    text: '#FFFFFF',
    subtext: 'rgba(255,255,255,0.88)',
    legendLabel: 'Biru Safir',
  },
  Pahing: {
    name: 'Pahing',
    neptu: 9,
    bg: '#BE123C',
    text: '#FFFFFF',
    subtext: 'rgba(255,255,255,0.88)',
    legendLabel: 'Merah Delima',
  },
  Pon: {
    name: 'Pon',
    neptu: 7,
    bg: '#FACC15',
    text: '#0F233D',
    subtext: 'rgba(15,35,61,0.82)',
    legendLabel: 'Kuning Emas',
  },
  Wage: {
    name: 'Wage',
    neptu: 4,
    bg: '#4338CA',
    text: '#FFFFFF',
    subtext: 'rgba(255,255,255,0.88)',
    legendLabel: 'Ungu Indigo',
  },
  Kliwon: {
    name: 'Kliwon',
    neptu: 8,
    bg: '#047857',
    text: '#FFFFFF',
    subtext: 'rgba(255,255,255,0.88)',
    legendLabel: 'Hijau Zamrud',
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
  const dayName = DAY_NAMES[dow];

  const pasaranIdx = mod(utcDays - PASARAN_EPOCH_UTC_DAYS, 5);
  const pasaran = PASARAN_LIST[pasaranIdx];
  const theme = PASARAN_THEMES[pasaran];
  const neptu = DAY_NEPTU[dow] + theme.neptu;

  const wukuDiffDays = utcDays - WUKU_GUMBREG_START_UTC_DAYS;
  const wukuOffsetWeeks = Math.floor(wukuDiffDays / 7);
  const wuku = WUKU_LIST[mod(5 + wukuOffsetWeeks, 30)];

  const jCal = computeSultanAgungDate(utcDays);

  return {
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
