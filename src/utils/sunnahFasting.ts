import { getHijriMonthName, getHijriParts, toDateKey } from './prayerAndHijri';

export type FastingCategory = 'senin_kamis' | 'ayyamul_bidh' | 'tahunan' | 'wajib' | 'haram';
export type FastingFilter = 'semua' | 'senin_kamis' | 'ayyamul_bidh' | 'tahunan';

export interface SunnahFastItem {
  id: string;
  name: string;
  shortLabel: string;
  cellLabel: string;
  category: FastingCategory;
  color: string;
  virtue: string;
  niatArabic: string;
  niatLatin: string;
  niatMeaning: string;
}

export interface DayFastingInfo {
  date: Date;
  dateKey: string;
  hijri: { day: number; month: number; year: number; monthName: string };
  isHaram: boolean;
  isWajib: boolean;
  hasSunnah: boolean;
  items: SunnahFastItem[];
  primaryColor: string | null;
}

const FASTING_LOG_KEY = 'sunnah_fasting_log_v1';

const FAST_CATALOG: Record<string, SunnahFastItem> = {
  senin: {
    id: 'senin',
    name: 'Puasa Senin',
    shortLabel: 'Senin',
    cellLabel: 'Senin',
    category: 'senin_kamis',
    color: '#0284C7',
    virtue: 'Hari diangkatnya amal manusia dan hari kelahiran Nabi Muhammad ﷺ (HR. Tirmidzi & Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ يَوْمِ الِاثْنَيْنِ لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma yaumil itsnaini lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah hari Senin karena Allah Ta‘ala.',
  },
  kamis: {
    id: 'kamis',
    name: 'Puasa Kamis',
    shortLabel: 'Kamis',
    cellLabel: 'Kamis',
    category: 'senin_kamis',
    color: '#0284C7',
    virtue: 'Pintu surga dibuka dan amal hamba dilaporkan kepada Allah pada hari Senin dan Kamis (HR. Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ يَوْمِ الْخَمِيْسِ لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma yaumil khamîsi lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah hari Kamis karena Allah Ta‘ala.',
  },
  ayyamul_bidh: {
    id: 'ayyamul_bidh',
    name: 'Puasa Ayyamul Bidh',
    shortLabel: 'Ayyamul Bidh',
    cellLabel: 'Bidh',
    category: 'ayyamul_bidh',
    color: '#059669',
    virtue: 'Berpuasa tiga hari setiap bulan (tgl 13, 14, 15 Hijriyah) senilai pahala puasa sepanjang tahun (HR. Bukhari & Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ أَيَّامِ الْبِيْضِ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma ayyâmil bîdhi sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah Ayyamul Bidh karena Allah Ta‘ala.',
  },
  arafah: {
    id: 'arafah',
    name: 'Puasa Arafah (9 Dzulhijjah)',
    shortLabel: 'Arafah',
    cellLabel: 'Arafah',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Menghapus dosa setahun yang lalu dan setahun yang akan datang bagi yang tidak sedang wukuf haji (HR. Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ عَرَفَةَ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma ‘arafata sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah Arafah karena Allah Ta‘ala.',
  },
  tarwiyah: {
    id: 'tarwiyah',
    name: 'Puasa Tarwiyah (8 Dzulhijjah)',
    shortLabel: 'Tarwiyah',
    cellLabel: 'Tarwyh',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Bagian dari 10 hari pertama Dzulhijjah yang amal shalihnya paling dicintai Allah (HR. Bukhari).',
    niatArabic: 'نَوَيْتُ صَوْمَ تَرْوِيَةَ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma tarwiyata sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah Tarwiyah karena Allah Ta‘ala.',
  },
  dzulhijjah_awal: {
    id: 'dzulhijjah_awal',
    name: 'Puasa Awal Dzulhijjah',
    shortLabel: 'Dzulhijjah',
    cellLabel: 'Dzulhj',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Sepuluh hari awal Dzulhijjah adalah hari-hari paling agung untuk beramal shalih dan berpuasa (HR. Bukhari & Abu Dawud).',
    niatArabic: 'نَوَيْتُ صَوْمَ شَهْرِ ذِي الْحِجَّةِ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma syahri dzil hijjati sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah bulan Dzulhijjah karena Allah Ta‘ala.',
  },
  tasua: {
    id: 'tasua',
    name: "Puasa Tasu'a (9 Muharram)",
    shortLabel: "Tasu'a",
    cellLabel: "Tasu'a",
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Mengiringi puasa Asyura pada 10 Muharram sebagai pembeda dan sunnah yang diniatkan Rasulullah ﷺ (HR. Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ تَاسُوْعَاءَ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma tâsû‘â-a sunnatan lillâhi ta‘âlâ.',
    niatMeaning: "Saya niat berpuasa sunnah Tasu'a karena Allah Ta‘ala.",
  },
  asyura: {
    id: 'asyura',
    name: 'Puasa Asyura (10 Muharram)',
    shortLabel: 'Asyura',
    cellLabel: 'Asyura',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Keutamaan puasa 10 Muharram adalah menghapus dosa setahun yang telah lalu (HR. Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ عَاشُوْرَاءَ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma ‘âsyûrâ-a sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah Asyura karena Allah Ta‘ala.',
  },
  muharram_11: {
    id: 'muharram_11',
    name: 'Puasa Sunnah 11 Muharram',
    shortLabel: '11 Muharram',
    cellLabel: '11 Muh',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Dianjurkan mengiringi hari Asyura sehari sebelum atau sesudahnya di bulan Muharram yang mulia.',
    niatArabic: 'نَوَيْتُ صَوْمَ شَهْرِ الْمُحَرَّمِ سُنَّةً لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma syahril muharrami sunnatan lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah bulan Muharram karena Allah Ta‘ala.',
  },
  syawal: {
    id: 'syawal',
    name: 'Puasa Sunnah Syawal (6 Hari)',
    shortLabel: 'Syawal',
    cellLabel: 'Syawal',
    category: 'tahunan',
    color: '#D97706',
    virtue: 'Berpuasa Ramadhan lalu diikuti 6 hari di bulan Syawal pahalanya seperti berpuasa sepanjang tahun (HR. Muslim).',
    niatArabic: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ سُنَّةِ الشَّوَّالِ لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma ghadin ‘an adâ’i sunnatisy syawwâli lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa sunnah bulan Syawal karena Allah Ta‘ala.',
  },
  ramadhan: {
    id: 'ramadhan',
    name: 'Puasa Wajib Ramadhan',
    shortLabel: 'Ramadhan',
    cellLabel: 'Rmd',
    category: 'wajib',
    color: '#4F46E5',
    virtue: 'Bulan penuh keberkahan, ampunan, dan diturunkannya Al-Qur’an. Puasa wajib bagi setiap muslim yang mampu.',
    niatArabic: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ فَرْضِ شَهْرِ رَمَضَانَ هٰذِهِ السَّنَةِ لِلّٰهِ تَعَالَى',
    niatLatin: 'Nawaitu shauma ghadin ‘an adâ’i fardhi syahri ramadhâna hâdzihis sanati lillâhi ta‘âlâ.',
    niatMeaning: 'Saya niat berpuasa esok hari menunaikan kewajiban Ramadhan tahun ini karena Allah Ta‘ala.',
  },
  idul_fitri: {
    id: 'idul_fitri',
    name: 'Hari Raya Idul Fitri (Haram Berpuasa)',
    shortLabel: 'Idul Fitri',
    cellLabel: 'Fitri',
    category: 'haram',
    color: '#DC2626',
    virtue: 'Umat Islam dilarang berpuasa pada hari raya Idul Fitri (1 Syawal) dan dianjurkan bersyukur serta bergembira.',
    niatArabic: '',
    niatLatin: '',
    niatMeaning: 'Hari terlarang berpuasa.',
  },
  idul_adha: {
    id: 'idul_adha',
    name: 'Hari Raya Idul Adha (Haram Berpuasa)',
    shortLabel: 'Idul Adha',
    cellLabel: 'Adha',
    category: 'haram',
    color: '#DC2626',
    virtue: 'Umat Islam dilarang berpuasa pada hari raya Idul Adha (10 Dzulhijjah) sebagai hari raya qurban.',
    niatArabic: '',
    niatLatin: '',
    niatMeaning: 'Hari terlarang berpuasa.',
  },
  tasyrik: {
    id: 'tasyrik',
    name: 'Hari Tasyrik (Haram Berpuasa)',
    shortLabel: 'Tasyrik',
    cellLabel: 'Tasyrik',
    category: 'haram',
    color: '#DC2626',
    virtue: 'Tanggal 11, 12, dan 13 Dzulhijjah adalah hari makan, minum, dan berdzikir mengingat Allah (HR. Muslim).',
    niatArabic: '',
    niatLatin: '',
    niatMeaning: 'Hari terlarang berpuasa.',
  },
};

export function getDayFastingInfo(date: Date): DayFastingInfo {
  const cleanDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dateKey = toDateKey(cleanDate);
  const hijriRaw = getHijriParts(cleanDate);
  const hijri = {
    ...hijriRaw,
    monthName: getHijriMonthName(hijriRaw.month),
  };
  const dow = cleanDate.getDay();

  // 1. Hari haram berpuasa (Idul Fitri, Idul Adha, Hari Tasyrik)
  if (hijri.month === 10 && hijri.day === 1) {
    return {
      date: cleanDate,
      dateKey,
      hijri,
      isHaram: true,
      isWajib: false,
      hasSunnah: false,
      items: [FAST_CATALOG.idul_fitri],
      primaryColor: FAST_CATALOG.idul_fitri.color,
    };
  }
  if (hijri.month === 12 && hijri.day === 10) {
    return {
      date: cleanDate,
      dateKey,
      hijri,
      isHaram: true,
      isWajib: false,
      hasSunnah: false,
      items: [FAST_CATALOG.idul_adha],
      primaryColor: FAST_CATALOG.idul_adha.color,
    };
  }
  if (hijri.month === 12 && (hijri.day === 11 || hijri.day === 12 || hijri.day === 13)) {
    return {
      date: cleanDate,
      dateKey,
      hijri,
      isHaram: true,
      isWajib: false,
      hasSunnah: false,
      items: [FAST_CATALOG.tasyrik],
      primaryColor: FAST_CATALOG.tasyrik.color,
    };
  }

  // 2. Bulan Ramadhan (puasa wajib)
  if (hijri.month === 9) {
    return {
      date: cleanDate,
      dateKey,
      hijri,
      isHaram: false,
      isWajib: true,
      hasSunnah: false,
      items: [FAST_CATALOG.ramadhan],
      primaryColor: FAST_CATALOG.ramadhan.color,
    };
  }

  // 3. Puasa sunnah (bisa bertepatan lebih dari satu keutamaan)
  const items: SunnahFastItem[] = [];

  if (hijri.month === 12 && hijri.day === 9) {
    items.push(FAST_CATALOG.arafah);
  } else if (hijri.month === 12 && hijri.day === 8) {
    items.push(FAST_CATALOG.tarwiyah);
  } else if (hijri.month === 12 && hijri.day >= 1 && hijri.day <= 7) {
    items.push(FAST_CATALOG.dzulhijjah_awal);
  } else if (hijri.month === 1 && hijri.day === 10) {
    items.push(FAST_CATALOG.asyura);
  } else if (hijri.month === 1 && hijri.day === 9) {
    items.push(FAST_CATALOG.tasua);
  } else if (hijri.month === 1 && hijri.day === 11) {
    items.push(FAST_CATALOG.muharram_11);
  } else if (hijri.month === 10 && hijri.day >= 2 && hijri.day <= 7) {
    items.push(FAST_CATALOG.syawal);
  }

  if (hijri.day === 13 || hijri.day === 14 || hijri.day === 15) {
    if (hijri.month === 8 && hijri.day === 15) {
      items.push({
        ...FAST_CATALOG.ayyamul_bidh,
        name: "Puasa Ayyamul Bidh · Nisfu Sya'ban",
        shortLabel: "Ayyamul Bidh · Nisfu Sya'ban",
        virtue:
          "Bertepatan dengan hari ke-15 Ayyamul Bidh dan pertengahan bulan Sya'ban; Nabi ﷺ banyak berpuasa di bulan Sya'ban (HR. Bukhari & Muslim).",
      });
    } else {
      items.push(FAST_CATALOG.ayyamul_bidh);
    }
  }

  if (dow === 1) {
    items.push(FAST_CATALOG.senin);
  } else if (dow === 4) {
    items.push(FAST_CATALOG.kamis);
  }

  const primaryColor = items[0]?.color ?? null;

  return {
    date: cleanDate,
    dateKey,
    hijri,
    isHaram: false,
    isWajib: false,
    hasSunnah: items.length > 0,
    items,
    primaryColor,
  };
}

export function matchesFastingFilter(info: DayFastingInfo, filter: FastingFilter): boolean {
  if (filter === 'semua') {
    return info.hasSunnah || info.isHaram || info.isWajib;
  }
  return info.items.some((item) => item.category === filter);
}

export function getMonthHijriSpan(year: number, month: number): string {
  const first = getHijriParts(new Date(year, month, 1));
  const last = getHijriParts(new Date(year, month + 1, 0));
  const firstMonth = getHijriMonthName(first.month);
  const lastMonth = getHijriMonthName(last.month);
  if (first.month === last.month && first.year === last.year) {
    return `${firstMonth} ${first.year} H`;
  }
  if (first.year === last.year) {
    return `${firstMonth} – ${lastMonth} ${last.year} H`;
  }
  return `${firstMonth} ${first.year} – ${lastMonth} ${last.year} H`;
}

export function getNextSunnahFast(
  fromDate: Date = new Date(),
  filter: FastingFilter = 'semua'
): { info: DayFastingInfo; daysAhead: number } | null {
  const base = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  for (let i = 0; i <= 60; i++) {
    const candidate = new Date(base);
    candidate.setDate(base.getDate() + i);
    const info = getDayFastingInfo(candidate);
    if (!info.hasSunnah) continue;
    if (filter === 'semua' || info.items.some((item) => item.category === filter)) {
      return { info, daysAhead: i };
    }
  }
  return null;
}

export function getFastingLog(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(FASTING_LOG_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function toggleFastingLog(dateKey: string): boolean {
  const log = getFastingLog();
  const nextVal = !log[dateKey];
  if (nextVal) log[dateKey] = true;
  else delete log[dateKey];
  try {
    localStorage.setItem(FASTING_LOG_KEY, JSON.stringify(log));
  } catch {
    // ignore
  }
  return nextVal;
}

export const FASTING_GUIDE_SUMMARY: Array<{
  title: string;
  timing: string;
  color: string;
  note: string;
}> = [
  {
    title: 'Puasa Senin & Kamis',
    timing: 'Setiap pekan',
    color: '#0284C7',
    note: 'Amal manusia diangkat dan diperiksa di hadapan Allah pada hari Senin dan Kamis.',
  },
  {
    title: 'Puasa Ayyamul Bidh',
    timing: 'Tgl 13, 14, 15 Hijriyah',
    color: '#059669',
    note: 'Pahalanya seperti puasa sepanjang tahun (kecuali 13 Dzulhijjah karena Hari Tasyrik).',
  },
  {
    title: 'Puasa Syawal (6 Hari)',
    timing: '2–7 Syawal / bulan Syawal',
    color: '#D97706',
    note: 'Menyempurnakan Ramadhan dengan 6 hari Syawal berpahala seperti berpuasa setahun penuh.',
  },
  {
    title: 'Dzulhijjah & Arafah',
    timing: '1–9 Dzulhijjah',
    color: '#D97706',
    note: 'Puncaknya 8 Dzulhijjah (Tarwiyah) dan 9 Dzulhijjah (Arafah) yang menghapus dosa 2 tahun.',
  },
  {
    title: "Tasu'a & Asyura",
    timing: '9 & 10 Muharram',
    color: '#D97706',
    note: 'Puasa Asyura (10 Muharram) menghapus dosa setahun lalu; utama diiringi 9 Muharram.',
  },
  {
    title: 'Hari Terlarang Berpuasa',
    timing: '1 Syawal & 10–13 Dzulhijjah',
    color: '#DC2626',
    note: 'Idul Fitri, Idul Adha, dan Hari Tasyrik diharamkan berpuasa walau jatuh di Senin/Kamis.',
  },
];
