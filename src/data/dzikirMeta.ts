import { DZIKIR_PAGI, DZIKIR_PETANG, type KeutamaanInfo } from './dzikirData';

export const NAVY = '#1E3A5F';
export const NAVY_LIGHT = '#2E5580';
export const GOLD = '#E8B930';
export const GOLD_DARK = '#9B7510';
export const GREEN = '#16A34A';

export const DZIKIR_THEMES = {
  pagi: {
    primary: '#0F4C5C',
    primaryLight: '#1A6B7C',
    headerGradient: 'linear-gradient(135deg, #1A6B7C 0%, #0F4C5C 100%)',
    verseGradient: 'linear-gradient(155deg, #175E6E 0%, #0F4C5C 60%, #0A3440 100%)',
    heroScrim:
      'linear-gradient(95deg, rgba(10, 48, 59, 0.92) 0%, rgba(15, 76, 92, 0.66) 54%, rgba(15, 76, 92, 0.12) 100%)',
    sealGradient: 'linear-gradient(140deg, #1A6B7C, #0F4C5C)',
    kicker: 'Setelah Subuh – Terbit Matahari',
    subtitle: 'Awali harimu dengan dzikir, menenangkan hati dan menguatkan iman.',
  },
  petang: {
    primary: '#1A2B4C',
    primaryLight: '#2A4372',
    headerGradient: 'linear-gradient(135deg, #2A4372 0%, #1A2B4C 100%)',
    verseGradient: 'linear-gradient(155deg, #243A64 0%, #1A2B4C 60%, #101C34 100%)',
    heroScrim:
      'linear-gradient(95deg, rgba(14, 24, 46, 0.93) 0%, rgba(26, 43, 76, 0.70) 54%, rgba(26, 43, 76, 0.14) 100%)',
    sealGradient: 'linear-gradient(140deg, #2A4372, #1A2B4C)',
    kicker: 'Setelah Ashar – Terbenam Matahari',
    subtitle: 'Akhiri harimu dengan dzikir, menjaga hati dan memohon perlindungan Allah.',
  },
} as const;

const A_AYAT_KURSI: KeutamaanInfo = {
  text: 'Siapa membacanya ketika pagi, ia dijaga dari gangguan jin hingga petang; siapa membacanya ketika petang, ia dijaga hingga pagi.',
  source: 'HR. Al-Hakim 2064; dinilai shahih oleh Al-Albani (Shahih At-Targhib 662)',
};

const A_QUL: KeutamaanInfo = {
  text: 'Bacalah Al-Ikhlas, Al-Falaq, dan An-Naas ketika petang dan pagi tiga kali, niscaya cukup bagimu dari segala sesuatu.',
  source: 'HR. Abu Dawud 5082, At-Tirmidzi 3575',
};

const A_SAYYIDUL: KeutamaanInfo = {
  text: 'Siapa membacanya di siang hari dengan penuh keyakinan lalu wafat sebelum petang, ia termasuk penghuni surga. Demikian pula bila dibaca di malam hari lalu wafat sebelum pagi.',
  source: 'HR. Al-Bukhari 6306',
};

const A_BISMILLAH: KeutamaanInfo = {
  text: 'Siapa membacanya tiga kali di pagi dan petang hari, tidak ada sesuatu pun yang dapat membahayakannya.',
  source: 'HR. Abu Dawud 5088, At-Tirmidzi 3388 (hasan shahih)',
};

const A_TASBIH: KeutamaanInfo = {
  text: 'Siapa membaca "Subhanallahi wa bihamdih" seratus kali di pagi dan petang hari, tidak ada yang datang pada hari kiamat dengan amalan lebih utama, kecuali orang yang membaca seperti itu atau lebih.',
  source: 'HR. Muslim 2692',
};

const A_TAHLIL: KeutamaanInfo = {
  text: 'Siapa membacanya sepuluh kali, pahalanya seperti memerdekakan empat budak dari keturunan Nabi Ismail.',
  source: 'HR. Muslim 2693',
};

const A_TASBIH_KHUSUS: KeutamaanInfo = {
  text: 'Empat kalimat ini, dibaca tiga kali, lebih berat timbangannya daripada dzikir yang dibaca sejak Subuh hingga waktu Dhuha.',
  source: 'HR. Muslim 2726',
};

const A_ISTIGHFAR: KeutamaanInfo = {
  text: 'Rasulullah ﷺ bersabda: "Wahai manusia, bertaubatlah kepada Allah, sungguh aku bertaubat kepada-Nya seratus kali dalam sehari."',
  source: 'HR. Muslim 2702',
};

const A_PERLINDUNGAN_DIRI: KeutamaanInfo = {
  text: 'Rasulullah ﷺ mengajarkan doa ini kepada Abu Bakar untuk dibaca ketika pagi, petang, dan menjelang tidur.',
  source: 'HR. Abu Dawud 5067, At-Tirmidzi 3392',
};

export const DZIKIR_KEUTAMAAN: Record<string, KeutamaanInfo> = {
  'pagi-2': A_AYAT_KURSI,
  'petang-2': A_AYAT_KURSI,
  'pagi-3': A_QUL,
  'pagi-4': A_QUL,
  'pagi-5': A_QUL,
  'petang-3': A_QUL,
  'petang-4': A_QUL,
  'petang-5': A_QUL,
  'pagi-6': {
    text: 'Dzikir yang biasa dibaca Rasulullah ﷺ setiap pagi.',
    source: 'HR. Muslim 2723',
  },
  'petang-6': {
    text: 'Dzikir yang biasa dibaca Rasulullah ﷺ setiap petang.',
    source: 'HR. Muslim 2723',
  },
  'pagi-8': A_SAYYIDUL,
  'petang-8': A_SAYYIDUL,
  'pagi-11': A_BISMILLAH,
  'petang-11': A_BISMILLAH,
  'pagi-15': A_TASBIH,
  'petang-15': A_TASBIH,
  'pagi-16': A_TAHLIL,
  'petang-16': A_TAHLIL,
  'pagi-17': A_TASBIH_KHUSUS,
  'petang-17': A_TASBIH_KHUSUS,
  'pagi-18': {
    text: 'Doa yang dibaca Rasulullah ﷺ setelah salam shalat Subuh.',
    source: 'HR. Ibnu Majah 925; dinilai shahih oleh Al-Albani',
  },
  'pagi-19': A_ISTIGHFAR,
  'petang-18': A_ISTIGHFAR,
  'pagi-22': A_PERLINDUNGAN_DIRI,
  'petang-21': A_PERLINDUNGAN_DIRI,
  'petang-23': {
    text: 'Seorang sahabat mengadu disengat kalajengking. Rasulullah ﷺ bersabda: "Seandainya ketika petang engkau membaca doa ini, ia tidak akan membahayakanmu."',
    source: 'HR. Muslim 2709',
  },
};

const ID_TO_POSITION = new Map<string, number>([
  ...DZIKIR_PAGI.map((item, idx) => [item.id, idx + 1] as const),
  ...DZIKIR_PETANG.map((item, idx) => [item.id, idx + 1] as const),
]);

const SINGLE_LOOP_POSITIONS = new Set([9, 12, 15, 16, 21]);

const AUDIO_FILE_OVERRIDES: Record<string, string> = {
  'petang-7': 'petang-7-v2',
  'petang-10': 'petang-10-v2',
};

export const DZIKIR_AUDIO_SEGMENTS: Record<string, number[]> = {
  'pagi-3': [18.42, 36.44],
  'pagi-4': [28.77, 56.08],
  'pagi-5': [37.88, 74.92],
  'pagi-11': [31.88, 63.58],
  'pagi-19': [
    3.1, 6.14, 9.2, 12.24, 15.3, 18.34, 21.4, 24.44, 27.5, 30.54, 33.6, 36.64, 39.7, 42.74, 45.8,
    48.84, 51.9, 54.94, 58, 61.04, 64.1, 67.14, 70.2, 73.24, 76.3, 79.34, 82.4, 85.44, 88.5, 91.54,
    94.6, 97.64, 100.7, 103.74, 106.8, 109.84, 112.9, 115.94, 119, 122.04, 125.1, 128.14, 131.2,
    134.24, 137.3, 140.34, 143.4, 146.44, 149.5, 152.54, 155.6, 158.64, 161.7, 164.74, 167.8, 170.84,
    173.9, 176.94, 180, 183.04, 186.1, 189.14, 192.2, 195.24, 198.3, 201.34, 204.4, 207.44, 210.5,
    213.54, 216.6, 219.64, 222.7, 225.74, 228.8, 231.84, 234.9, 237.94, 241, 244.04, 247.1, 250.14,
    253.2, 256.24, 259.3, 262.34, 265.4, 268.44, 271.5, 274.54, 277.6, 280.64, 283.7, 286.74, 289.8,
    292.84, 295.9, 298.94, 302,
  ],
  'pagi-20': [14.54, 29.04, 43.54, 58.04, 72.54, 87.04, 101.54, 116.04, 130.54],
  'pagi-23': [
    4.64, 9.24, 13.84, 18.44, 23.04, 27.64, 32.24, 36.84, 41.44, 46.04, 50.64, 55.24, 59.84, 64.44,
    69.04, 73.64, 78.24, 82.84, 87.44, 92.04, 96.64, 101.24, 105.84, 110.44, 115.04, 119.64, 124.24,
    128.84, 133.44, 138.04, 142.64, 147.24, 151.84, 156.44, 161.04, 165.64, 170.24, 174.84, 179.44,
    184.04, 188.64, 193.24, 197.84, 202.44, 207.04, 211.64, 216.24, 220.84, 225.44, 230.04, 234.64,
    239.24, 243.84, 248.44, 253.04, 257.64, 262.24, 266.84, 271.44, 276.04, 280.64, 285.24, 289.84,
    294.44, 299.04, 303.64, 308.24, 312.84, 317.44, 322.04, 326.64, 331.24, 335.84, 340.44, 345.04,
    349.64, 354.24, 358.84, 363.44, 368.04, 372.64, 377.24, 381.84, 386.44, 391.04, 395.64, 400.24,
    404.84, 409.44, 414.04, 418.64, 423.24, 427.84, 432.44, 437.04, 441.64, 446.24, 450.84, 455.44,
  ],
  'pagi-24': [6.34, 12.7, 19.04, 25.4, 31.74, 38.1, 44.44, 50.8, 57.14],
  'petang-3': [19.54, 37.76],
  'petang-4': [29.36, 57.02],
  'petang-5': [37.92, 75.3],
  'petang-11': [33.68, 67.1],
  'petang-19': [
    3.1, 6.14, 9.2, 12.24, 15.3, 18.34, 21.4, 24.44, 27.5, 30.54, 33.6, 36.64, 39.7, 42.74, 45.8,
    48.84, 51.9, 54.94, 58, 61.04, 64.1, 67.14, 70.2, 73.24, 76.3, 79.34, 82.4, 85.44, 88.5, 91.54,
    94.6, 97.64, 100.7, 103.74, 106.8, 109.84, 112.9, 115.94, 119, 122.04, 125.1, 128.14, 131.2,
    134.24, 137.3, 140.34, 143.4, 146.44, 149.5, 152.54, 155.6, 158.64, 161.7, 164.74, 167.8, 170.84,
    173.9, 176.94, 180, 183.04, 186.1, 189.14, 192.2, 195.24, 198.3, 201.34, 204.4, 207.44, 210.5,
    213.54, 216.6, 219.64, 222.7, 225.74, 228.8, 231.84, 234.9, 237.94, 241, 244.04, 247.1, 250.14,
    253.2, 256.24, 259.3, 262.34, 265.4, 268.44, 271.5, 274.54, 277.6, 280.64, 283.7, 286.74, 289.8,
    292.84, 295.9, 298.94, 302,
  ],
  'petang-20': [14.54, 29.04, 43.54, 58.04, 72.54, 87.04, 101.54, 116.04, 130.54],
  'petang-22': [
    4.64, 9.24, 13.84, 18.44, 23.04, 27.64, 32.24, 36.84, 41.44, 46.04, 50.64, 55.24, 59.84, 64.44,
    69.04, 73.64, 78.24, 82.84, 87.44, 92.04, 96.64, 101.24, 105.84, 110.44, 115.04, 119.64, 124.24,
    128.84, 133.44, 138.04, 142.64, 147.24, 151.84, 156.44, 161.04, 165.64, 170.24, 174.84, 179.44,
    184.04, 188.64, 193.24, 197.84, 202.44, 207.04, 211.64, 216.24, 220.84, 225.44, 230.04, 234.64,
    239.24, 243.84, 248.44, 253.04, 257.64, 262.24, 266.84, 271.44, 276.04, 280.64, 285.24, 289.84,
    294.44, 299.04, 303.64, 308.24, 312.84, 317.44, 322.04, 326.64, 331.24, 335.84, 340.44, 345.04,
    349.64, 354.24, 358.84, 363.44, 368.04, 372.64, 377.24, 381.84, 386.44, 391.04, 395.64, 400.24,
    404.84, 409.44, 414.04, 418.64, 423.24, 427.84, 432.44, 437.04, 441.64, 446.24, 450.84, 455.44,
  ],
  'petang-23': [10.18, 20.46],
  'petang-24': [6.34, 12.7, 19.04, 25.4, 31.74, 38.1, 44.44, 50.8, 57.14],
};

export function getAudioStem(id: string): string | null {
  if (id === 'pagi-intro') return 'judul-pagi';
  if (id === 'petang-intro') return 'judul-petang';
  const match = /^(pagi|petang)-\d+$/.exec(id)?.[1];
  const pos = ID_TO_POSITION.get(id);
  if (!match || !pos) return null;
  const key = `${match}-${pos}`;
  return AUDIO_FILE_OVERRIDES[key] ?? key;
}

export function getAudioUrl(id: string): string | null {
  const stem = getAudioStem(id);
  if (!stem) return null;
  return new URL(`/audio/dzikir/${stem}.mp3`, window.location.origin).href;
}

export function getAudioSegments(id: string): number[] | null {
  const stem = getAudioStem(id);
  return stem ? DZIKIR_AUDIO_SEGMENTS[stem] ?? null : null;
}

export function getAudioCountPerPlay(id: string): number {
  const pos = ID_TO_POSITION.get(id);
  return pos && SINGLE_LOOP_POSITIONS.has(pos) ? 1 : Infinity;
}

export const ARABIC_FONTS = [
  { id: 'amiri', label: 'Amiri (Naskh)', css: "'Amiri', 'Scheherazade New', serif" },
  { id: 'naskh', label: 'Noto Naskh', css: "'Noto Naskh Arabic', 'Amiri', serif" },
  { id: 'system', label: 'Sistem', css: 'system-ui, sans-serif' },
];

export const AUDIO_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const DZIKIR_BENEFITS = [
  { icon: 'ri-heart-3-line', label: 'Menjaga Hati' },
  { icon: 'ri-shield-check-line', label: 'Menguatkan Iman' },
  { icon: 'ri-leaf-line', label: 'Melindungi dari Keburukan' },
  { icon: 'ri-sparkling-2-line', label: 'Mendatangkan Keberkahan' },
];

export const MISI_DZIKIR_CONFIG = {
  rules: [
    'Check-in harian otomatis saat dzikir pagi & petang tercatat tuntas.',
    'Kotak hari menyala dari catatan tracker — tidak perlu lapor manual.',
    'Hari yang terlewat tidak dapat diulang.',
  ],
  checklist: [
    'Saya siap membaca dzikir pagi & petang setiap hari selama tantangan',
    'Saya akan mencatat bacaan dengan jujur',
    'Saya paham hari yang terlewat tidak dapat diulang',
  ],
};

export interface TasbihPreset {
  id: string;
  arabic: string;
  label: string;
  target: number;
}

export const TASBIH_PRESETS: TasbihPreset[] = [
  { id: 'subhanallah', arabic: 'سُبْحَانَ اللهِ', label: 'Subhanallah', target: 33 },
  { id: 'alhamdulillah', arabic: 'الْحَمْدُ لِلَّهِ', label: 'Alhamdulillah', target: 33 },
  { id: 'allahuakbar', arabic: 'اللهُ أَكْبَرُ', label: 'Allahu Akbar', target: 33 },
  { id: 'istighfar', arabic: 'أَسْتَغْفِرُ اللهَ', label: 'Istighfar', target: 100 },
  { id: 'shalawat', arabic: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', label: 'Shalawat', target: 100 },
  { id: 'tahlil', arabic: 'لَا إِلَهَ إِلَّا اللهُ', label: 'Tahlil', target: 100 },
];

export const TASBIH_TARGETS = [33, 100, 1000];
