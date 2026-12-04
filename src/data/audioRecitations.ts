export type ReciterId = 7 | 1 | 6 | 3 | 4 | 5;

export interface AudioRecitation {
  id: ReciterId;
  reciter_name: string;
  style: string;
  slug: string;
  everyayah_folder: string;
  is_active: boolean;
  allow_download: boolean;
}

export const AUDIO_RECITATIONS: AudioRecitation[] = [
  {
    id: 7,
    reciter_name: 'Mishary Alafasy',
    style: 'Murattal',
    slug: 'mishary-alafasy',
    everyayah_folder: 'Alafasy_128kbps',
    is_active: true,
    allow_download: true,
  },
  {
    id: 1,
    reciter_name: 'Abdul Basit Murattal',
    style: 'Murattal',
    slug: 'abdul-basit-murattal',
    everyayah_folder: 'Abdul_Basit_Murattal_192kbps',
    is_active: true,
    allow_download: true,
  },
  {
    id: 6,
    reciter_name: 'Mahmoud Khalil Al-Husary',
    style: 'Murattal',
    slug: 'mahmoud-khalil-al-husary',
    everyayah_folder: 'Husary_128kbps',
    is_active: true,
    allow_download: true,
  },
  {
    id: 3,
    reciter_name: 'Abdurrahman As-Sudais',
    style: 'Murattal',
    slug: 'abdurrahman-as-sudais',
    everyayah_folder: 'Abdurrahmaan_As-Sudais_192kbps',
    is_active: true,
    allow_download: true,
  },
  {
    id: 4,
    reciter_name: 'Abu Bakr Asy-Syathiri',
    style: 'Murattal',
    slug: 'abu-bakr-asy-syathiri',
    everyayah_folder: 'Abu_Bakr_Ash-Shaatree_128kbps',
    is_active: true,
    allow_download: true,
  },
  {
    id: 5,
    reciter_name: "Hani Ar-Rifa'i",
    style: 'Murattal',
    slug: 'hani-ar-rifai',
    everyayah_folder: 'Hani_Rifai_192kbps',
    is_active: true,
    allow_download: true,
  },
];

export const ACTIVE_RECITATIONS: AudioRecitation[] = AUDIO_RECITATIONS.filter((r) => r.is_active);

export function getRecitationById(id: number): AudioRecitation {
  return (
    AUDIO_RECITATIONS.find((r) => r.id === id && r.is_active) ??
    AUDIO_RECITATIONS[0]
  );
}

export function normalizeReciterId(raw: unknown): ReciterId {
  if (typeof raw === 'number') {
    const match = AUDIO_RECITATIONS.find((r) => r.id === raw && r.is_active);
    if (match) return match.id;
  }
  if (typeof raw === 'string') {
    const legacyMap: Record<string, ReciterId> = {
      '05': 7,
      '03': 3,
      '01': 7,
      '02': 7,
      '04': 4,
      '06': 6,
      '7': 7,
      '1': 1,
      '6': 6,
      '3': 3,
      '4': 4,
      '5': 5,
    };
    if (legacyMap[raw]) return legacyMap[raw];
  }
  return 7;
}

export function buildEveryAyahUrl(
  reciterOrFolder: AudioRecitation | string,
  surahNumber: number,
  ayahNumber: number
): string {
  const folder =
    typeof reciterOrFolder === 'string'
      ? reciterOrFolder
      : reciterOrFolder.everyayah_folder;
  const sss = String(Math.max(1, Math.min(114, Math.trunc(surahNumber)))).padStart(3, '0');
  const aaa = String(Math.max(1, Math.trunc(ayahNumber))).padStart(3, '0');
  return `https://everyayah.com/data/${folder}/${sss}${aaa}.mp3`;
}
