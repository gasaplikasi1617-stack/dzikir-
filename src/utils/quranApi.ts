export type QariId = '01' | '02' | '03' | '04' | '05' | '06';

export const QARI_OPTIONS: Array<{ id: QariId; name: string }> = [
  { id: '05', name: 'Misyari Rasyid Al-Afasy' },
  { id: '03', name: 'Abdurrahman As-Sudais' },
  { id: '06', name: 'Yasser Al-Dosari' },
  { id: '01', name: 'Abdullah Al-Juhany' },
  { id: '02', name: 'Abdul Muhsin Al-Qasim' },
  { id: '04', name: 'Ibrahim Al-Dossari' },
];

export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi?: string;
  audioFull?: Record<string, string>;
}

export interface AyatItem {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio: Record<string, string>;
}

export interface SurahDetail extends SurahSummary {
  ayat: AyatItem[];
}

export interface TafsirItem {
  ayat: number;
  teks: string;
}

export interface JuzStartInfo {
  juz: number;
  surah: number;
  ayat: number;
  label: string;
}

export const JUZ_START_MAP: JuzStartInfo[] = [
  { juz: 1, surah: 1, ayat: 1, label: 'Al-Fatihah: 1' },
  { juz: 2, surah: 2, ayat: 142, label: 'Al-Baqarah: 142' },
  { juz: 3, surah: 2, ayat: 253, label: 'Al-Baqarah: 253' },
  { juz: 4, surah: 3, ayat: 93, label: 'Ali ‘Imran: 93' },
  { juz: 5, surah: 4, ayat: 24, label: 'An-Nisa’: 24' },
  { juz: 6, surah: 4, ayat: 148, label: 'An-Nisa’: 148' },
  { juz: 7, surah: 5, ayat: 82, label: 'Al-Ma’idah: 82' },
  { juz: 8, surah: 6, ayat: 111, label: 'Al-An’am: 111' },
  { juz: 9, surah: 7, ayat: 88, label: 'Al-A’raf: 88' },
  { juz: 10, surah: 8, ayat: 41, label: 'Al-Anfal: 41' },
  { juz: 11, surah: 9, ayat: 93, label: 'At-Taubah: 93' },
  { juz: 12, surah: 11, ayat: 6, label: 'Hud: 6' },
  { juz: 13, surah: 12, ayat: 53, label: 'Yusuf: 53' },
  { juz: 14, surah: 15, ayat: 1, label: 'Al-Hijr: 1' },
  { juz: 15, surah: 17, ayat: 1, label: 'Al-Isra’: 1' },
  { juz: 16, surah: 18, ayat: 75, label: 'Al-Kahfi: 75' },
  { juz: 17, surah: 21, ayat: 1, label: 'Al-Anbiya’: 1' },
  { juz: 18, surah: 23, ayat: 1, label: 'Al-Mu’minun: 1' },
  { juz: 19, surah: 25, ayat: 21, label: 'Al-Furqan: 21' },
  { juz: 20, surah: 27, ayat: 56, label: 'An-Naml: 56' },
  { juz: 21, surah: 29, ayat: 46, label: 'Al-‘Ankabut: 46' },
  { juz: 22, surah: 33, ayat: 31, label: 'Al-Ahzab: 31' },
  { juz: 23, surah: 36, ayat: 28, label: 'Yasin: 28' },
  { juz: 24, surah: 39, ayat: 32, label: 'Az-Zumar: 32' },
  { juz: 25, surah: 41, ayat: 47, label: 'Fussilat: 47' },
  { juz: 26, surah: 46, ayat: 1, label: 'Al-Ahqaf: 1' },
  { juz: 27, surah: 51, ayat: 31, label: 'Az-Zariyat: 31' },
  { juz: 28, surah: 58, ayat: 1, label: 'Al-Mujadalah: 1' },
  { juz: 29, surah: 67, ayat: 1, label: 'Al-Mulk: 1' },
  { juz: 30, surah: 78, ayat: 1, label: 'An-Naba’: 1' },
];

export const POPULAR_SURAHS = [
  { nomor: 18, label: 'Al-Kahfi', note: 'Sunnah Jumat' },
  { nomor: 36, label: 'Yasin', note: '83 ayat' },
  { nomor: 67, label: 'Al-Mulk', note: 'Sebelum tidur' },
  { nomor: 55, label: 'Ar-Rahman', note: '78 ayat' },
  { nomor: 56, label: 'Al-Waqi‘ah', note: '96 ayat' },
];

const SURAH_LIST_KEY = 'quran_surah_list_v1';
const QURAN_CACHE_NAME = 'quran-api-v1';

const memDetailCache = new Map<number, SurahDetail>();
const memTafsirCache = new Map<number, TafsirItem[]>();

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type') ?? '').toLowerCase().includes('application/json');
}

async function fetchJsonTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!isJsonResponse(res)) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function readCacheStorage<T>(cacheKey: string): Promise<T | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(QURAN_CACHE_NAME);
    const match = await cache.match(cacheKey);
    if (!match) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

async function writeCacheStorage(cacheKey: string, payload: unknown): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(QURAN_CACHE_NAME);
    await cache.put(
      cacheKey,
      new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchSurahList(): Promise<SurahSummary[]> {
  try {
    const cachedRaw = localStorage.getItem(SURAH_LIST_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { ts?: number; data?: SurahSummary[] };
      if (Array.isArray(parsed.data) && parsed.data.length === 114) {
        return parsed.data;
      }
    }
  } catch {
    // ignore
  }

  // Try local/Vercel API proxy and direct CORS endpoints in sequence/fallback
  const candidates: Array<() => Promise<SurahSummary[] | null>> = [
    async () => {
      const r = await fetchJsonTimeout<{ data?: SurahSummary[] }>('/api/quran/surah', 6000);
      return Array.isArray(r?.data) && r.data.length > 0 ? r.data : null;
    },
    async () => {
      const r = await fetchJsonTimeout<{ data?: SurahSummary[] }>('https://equran.id/api/v2/surat', 6500);
      return Array.isArray(r?.data) && r.data.length > 0 ? r.data : null;
    },
    async () => {
      const r = await fetchJsonTimeout<{
        data?: Array<{
          number?: number;
          numberOfVerses?: number;
          name?: { short?: string; transliteration?: { id?: string }; translation?: { id?: string } };
          revelation?: { id?: string };
          tafsir?: { id?: string };
        }>;
      }>('https://api.quran.gading.dev/surah', 6500);
      if (!Array.isArray(r?.data) || r.data.length === 0) return null;
      return r.data.map((s) => ({
        nomor: s.number ?? 0,
        nama: s.name?.short ?? '',
        namaLatin: s.name?.transliteration?.id ?? '',
        jumlahAyat: s.numberOfVerses ?? 0,
        tempatTurun: s.revelation?.id ?? '',
        arti: s.name?.translation?.id ?? '',
        deskripsi: s.tafsir?.id ?? '',
        audioFull: {},
      }));
    },
  ];

  for (const loader of candidates) {
    const list = await loader();
    if (list && list.length > 0) {
      try {
        localStorage.setItem(SURAH_LIST_KEY, JSON.stringify({ ts: Date.now(), data: list }));
      } catch {
        // ignore quota errors
      }
      return list;
    }
  }

  throw new Error('Tidak dapat memuat daftar surah. Periksa koneksi internet Anda.');
}

export async function fetchSurahDetail(surahNumber: number): Promise<SurahDetail> {
  const memHit = memDetailCache.get(surahNumber);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache__/surah/${surahNumber}`;
  const diskHit = await readCacheStorage<SurahDetail>(cacheKey);
  if (diskHit && Array.isArray(diskHit.ayat) && diskHit.ayat.length > 0) {
    memDetailCache.set(surahNumber, diskHit);
    return diskHit;
  }

  const normalizeEq = (d: Partial<SurahDetail> | undefined | null): SurahDetail | null => {
    if (!d || !Array.isArray(d.ayat) || d.ayat.length === 0) return null;
    return {
      nomor: d.nomor ?? surahNumber,
      nama: d.nama ?? '',
      namaLatin: d.namaLatin ?? `Surah ${surahNumber}`,
      jumlahAyat: d.jumlahAyat ?? d.ayat.length,
      tempatTurun: d.tempatTurun ?? '',
      arti: d.arti ?? '',
      deskripsi: d.deskripsi ?? '',
      audioFull: d.audioFull ?? {},
      ayat: d.ayat,
    };
  };

  // 1. Local/Vercel proxy
  const serverRes = await fetchJsonTimeout<{ data?: SurahDetail }>(
    `/api/quran/surah?number=${surahNumber}`,
    6500
  );
  const fromServer = normalizeEq(serverRes?.data);
  if (fromServer) {
    memDetailCache.set(surahNumber, fromServer);
    void writeCacheStorage(cacheKey, fromServer);
    return fromServer;
  }

  // 2. Direct CORS equran.id
  const eqRes = await fetchJsonTimeout<{ data?: SurahDetail }>(
    `https://equran.id/api/v2/surat/${surahNumber}`,
    6500
  );
  const fromEq = normalizeEq(eqRes?.data);
  if (fromEq) {
    memDetailCache.set(surahNumber, fromEq);
    void writeCacheStorage(cacheKey, fromEq);
    return fromEq;
  }

  // 3. Direct CORS quran.gading.dev
  const gRes = await fetchJsonTimeout<{
    data?: {
      number?: number;
      numberOfVerses?: number;
      name?: { short?: string; transliteration?: { id?: string }; translation?: { id?: string } };
      revelation?: { id?: string };
      tafsir?: { id?: string };
      verses?: Array<{
        number?: { inSurah?: number };
        text?: { arab?: string; transliteration?: { en?: string } };
        translation?: { id?: string };
        audio?: { primary?: string };
      }>;
    };
  }>(`https://api.quran.gading.dev/surah/${surahNumber}`, 6500);

  const s = gRes?.data;
  const verses = s?.verses;
  if (s && Array.isArray(verses) && verses.length > 0) {
    const mapped: SurahDetail = {
      nomor: s.number ?? surahNumber,
      nama: s.name?.short ?? '',
      namaLatin: s.name?.transliteration?.id ?? `Surah ${surahNumber}`,
      jumlahAyat: s.numberOfVerses ?? verses.length,
      tempatTurun: s.revelation?.id ?? '',
      arti: s.name?.translation?.id ?? '',
      deskripsi: s.tafsir?.id ?? '',
      audioFull: {},
      ayat: verses.map((v): AyatItem => {
        const audio: Record<string, string> = v.audio?.primary ? { '05': v.audio.primary } : {};
        return {
          nomorAyat: v.number?.inSurah ?? 0,
          teksArab: v.text?.arab ?? '',
          teksLatin: v.text?.transliteration?.en ?? '',
          teksIndonesia: v.translation?.id ?? '',
          audio,
        };
      }),
    };
    memDetailCache.set(surahNumber, mapped);
    void writeCacheStorage(cacheKey, mapped);
    return mapped;
  }

  // 4. Direct CORS alquran.cloud backup
  const acRes = await fetchJsonTimeout<{
    data?: Array<{
      number?: number;
      name?: string;
      englishName?: string;
      revelationType?: string;
      numberOfAyahs?: number;
      ayahs?: Array<{ numberInSurah?: number; text?: string; audio?: string }>;
    }>;
  }>(
    `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,id.indonesian,ar.alafasy`,
    7000
  );

  if (Array.isArray(acRes?.data) && acRes.data.length >= 2) {
    const arabEdition = acRes.data[0];
    const idEdition = acRes.data[1];
    const audioEdition = acRes.data[2];
    const arabAyahs = arabEdition.ayahs ?? [];
    const idAyahs = idEdition.ayahs ?? [];
    const audioAyahs = audioEdition?.ayahs ?? [];

    if (arabAyahs.length > 0) {
      const mapped: SurahDetail = {
        nomor: arabEdition.number ?? surahNumber,
        nama: arabEdition.name ?? '',
        namaLatin: arabEdition.englishName ?? `Surah ${surahNumber}`,
        jumlahAyat: arabEdition.numberOfAyahs ?? arabAyahs.length,
        tempatTurun: arabEdition.revelationType === 'Medinan' ? 'Madinah' : 'Mekah',
        arti: '',
        audioFull: {},
        ayat: arabAyahs.map((a, idx): AyatItem => {
          const audioUrl = audioAyahs[idx]?.audio;
          const audio: Record<string, string> = audioUrl ? { '05': audioUrl } : {};
          return {
            nomorAyat: a.numberInSurah ?? idx + 1,
            teksArab: a.text ?? '',
            teksLatin: '',
            teksIndonesia: idAyahs[idx]?.text ?? '',
            audio,
          };
        }),
      };
      memDetailCache.set(surahNumber, mapped);
      void writeCacheStorage(cacheKey, mapped);
      return mapped;
    }
  }

  throw new Error(`Gagal memuat Surah ${surahNumber}. Coba muat ulang kembali.`);
}

export async function fetchSurahTafsir(surahNumber: number): Promise<TafsirItem[]> {
  const memHit = memTafsirCache.get(surahNumber);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache__/tafsir/${surahNumber}`;
  const diskHit = await readCacheStorage<TafsirItem[]>(cacheKey);
  if (diskHit && diskHit.length > 0) {
    memTafsirCache.set(surahNumber, diskHit);
    return diskHit;
  }

  const serverRes = await fetchJsonTimeout<{ data?: { tafsir?: TafsirItem[] } }>(
    `/api/quran/surah?number=${surahNumber}&tafsir=1`,
    6500
  );
  if (Array.isArray(serverRes?.data?.tafsir) && serverRes.data.tafsir.length > 0) {
    memTafsirCache.set(surahNumber, serverRes.data.tafsir);
    void writeCacheStorage(cacheKey, serverRes.data.tafsir);
    return serverRes.data.tafsir;
  }

  const eqRes = await fetchJsonTimeout<{ data?: { tafsir?: TafsirItem[] } }>(
    `https://equran.id/api/v2/tafsir/${surahNumber}`,
    6500
  );
  if (Array.isArray(eqRes?.data?.tafsir) && eqRes.data.tafsir.length > 0) {
    memTafsirCache.set(surahNumber, eqRes.data.tafsir);
    void writeCacheStorage(cacheKey, eqRes.data.tafsir);
    return eqRes.data.tafsir;
  }

  return [];
}

export function resolveAyahAudioUrl(ayat: AyatItem, qariId: QariId): string | null {
  return (
    ayat.audio?.[qariId] ||
    ayat.audio?.['05'] ||
    Object.values(ayat.audio ?? {}).find(Boolean) ||
    null
  );
}
