import {
  ACTIVE_RECITATIONS,
  buildEveryAyahUrl,
  getRecitationById,
  normalizeReciterId,
  type AudioRecitation,
  type ReciterId,
} from '../data/audioRecitations';

export {
  ACTIVE_RECITATIONS,
  buildEveryAyahUrl,
  getRecitationById,
  normalizeReciterId,
  type AudioRecitation,
  type ReciterId,
};

export interface QuranWord {
  id: number;
  position: number;
  char_type_name: 'word' | 'end';
  text_uthmani: string;
  line_number: number;
  page_number: number;
}

export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  pages: [number, number];
  bismillahPre: boolean;
  deskripsi?: string;
}

export interface AyatItem {
  id: number;
  surahNumber: number;
  verseKey: string;
  nomorAyat: number;
  pageNumber: number;
  juzNumber: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  words: QuranWord[];
}

export interface SurahDetail extends SurahSummary {
  ayat: AyatItem[];
}

export interface MushafPageData {
  pageNumber: number;
  juzNumber: number;
  surahIds: number[];
  verses: AyatItem[];
}

export interface TafsirItem {
  ayat: number;
  teks: string;
}

export type VerseTimingSegment = [wordPosition: number, startMs: number, endMs: number];

export interface VerseTiming {
  verse_key: string;
  verse_number: number;
  timestamp_from: number;
  timestamp_to: number;
  duration: number;
  segments: VerseTimingSegment[];
}

export interface ChapterRecitationTiming {
  reciter_id: number;
  surah_id: number;
  audio_url: string;
  file_size: number;
  has_word_segments: boolean;
  timestamps: VerseTiming[];
}

export interface JuzStartInfo {
  juz: number;
  surah: number;
  ayat: number;
  page: number;
  label: string;
}

export const JUZ_START_MAP: JuzStartInfo[] = [
  { juz: 1, surah: 1, ayat: 1, page: 1, label: 'Al-Fatihah: 1' },
  { juz: 2, surah: 2, ayat: 142, page: 22, label: 'Al-Baqarah: 142' },
  { juz: 3, surah: 2, ayat: 253, page: 42, label: 'Al-Baqarah: 253' },
  { juz: 4, surah: 3, ayat: 93, page: 62, label: 'Ali ‘Imran: 93' },
  { juz: 5, surah: 4, ayat: 24, page: 82, label: 'An-Nisa’: 24' },
  { juz: 6, surah: 4, ayat: 148, page: 102, label: 'An-Nisa’: 148' },
  { juz: 7, surah: 5, ayat: 82, page: 121, label: 'Al-Ma’idah: 82' },
  { juz: 8, surah: 6, ayat: 111, page: 142, label: 'Al-An’am: 111' },
  { juz: 9, surah: 7, ayat: 88, page: 162, label: 'Al-A’raf: 88' },
  { juz: 10, surah: 8, ayat: 41, page: 182, label: 'Al-Anfal: 41' },
  { juz: 11, surah: 9, ayat: 93, page: 201, label: 'At-Taubah: 93' },
  { juz: 12, surah: 11, ayat: 6, page: 222, label: 'Hud: 6' },
  { juz: 13, surah: 12, ayat: 53, page: 242, label: 'Yusuf: 53' },
  { juz: 14, surah: 15, ayat: 1, page: 262, label: 'Al-Hijr: 1' },
  { juz: 15, surah: 17, ayat: 1, page: 282, label: 'Al-Isra’: 1' },
  { juz: 16, surah: 18, ayat: 75, page: 302, label: 'Al-Kahfi: 75' },
  { juz: 17, surah: 21, ayat: 1, page: 322, label: 'Al-Anbiya’: 1' },
  { juz: 18, surah: 23, ayat: 1, page: 342, label: 'Al-Mu’minun: 1' },
  { juz: 19, surah: 25, ayat: 21, page: 362, label: 'Al-Furqan: 21' },
  { juz: 20, surah: 27, ayat: 56, page: 382, label: 'An-Naml: 56' },
  { juz: 21, surah: 29, ayat: 46, page: 402, label: 'Al-‘Ankabut: 46' },
  { juz: 22, surah: 33, ayat: 31, page: 422, label: 'Al-Ahzab: 31' },
  { juz: 23, surah: 36, ayat: 28, page: 442, label: 'Yasin: 28' },
  { juz: 24, surah: 39, ayat: 32, page: 462, label: 'Az-Zumar: 32' },
  { juz: 25, surah: 41, ayat: 47, page: 482, label: 'Fussilat: 47' },
  { juz: 26, surah: 46, ayat: 1, page: 502, label: 'Al-Ahqaf: 1' },
  { juz: 27, surah: 51, ayat: 31, page: 522, label: 'Az-Zariyat: 31' },
  { juz: 28, surah: 58, ayat: 1, page: 542, label: 'Al-Mujadalah: 1' },
  { juz: 29, surah: 67, ayat: 1, page: 562, label: 'Al-Mulk: 1' },
  { juz: 30, surah: 78, ayat: 1, page: 582, label: 'An-Naba’: 1' },
];

export const POPULAR_SURAHS = [
  { nomor: 18, label: 'Al-Kahfi', note: 'Sunnah Jumat' },
  { nomor: 36, label: 'Yasin', note: '83 ayat' },
  { nomor: 67, label: 'Al-Mulk', note: 'Sebelum tidur' },
  { nomor: 55, label: 'Ar-Rahman', note: '78 ayat' },
  { nomor: 56, label: 'Al-Waqi‘ah', note: '96 ayat' },
];

const SURAH_LIST_KEY = 'quran_surah_list_v2';
const QURAN_CACHE_NAME = 'quran-api-v2';

const memDetailCache = new Map<number, SurahDetail>();
const memPageCache = new Map<number, MushafPageData>();
const memTafsirCache = new Map<number, TafsirItem[]>();
const memRecitationCache = new Map<string, ChapterRecitationTiming>();

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type') ?? '').toLowerCase().includes('application/json');
}

function stripTranslationTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonTimeout<T>(url: string, timeoutMs = 9500): Promise<T | null> {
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
      const parsed = JSON.parse(cachedRaw) as { data?: SurahSummary[] };
      if (Array.isArray(parsed.data) && parsed.data.length === 114) {
        return parsed.data;
      }
    }
  } catch {
    // ignore
  }

  // 1. Proxy server
  const proxyRes = await fetchJsonTimeout<{ data?: SurahSummary[] }>('/api/quran/surah', 8500);
  if (Array.isArray(proxyRes?.data) && proxyRes.data.length === 114) {
    try {
      localStorage.setItem(SURAH_LIST_KEY, JSON.stringify({ ts: Date.now(), data: proxyRes.data }));
    } catch {
      // ignore
    }
    return proxyRes.data;
  }

  // 2. Direct Quran.com API v4
  const qdcRes = await fetchJsonTimeout<{
    chapters?: Array<{
      id?: number;
      revelation_place?: string;
      bismillah_pre?: boolean;
      name_simple?: string;
      name_arabic?: string;
      verses_count?: number;
      pages?: [number, number];
      translated_name?: { name?: string };
    }>;
  }>('https://api.quran.com/api/v4/chapters?language=id', 9000);

  if (Array.isArray(qdcRes?.chapters) && qdcRes.chapters.length > 0) {
    const mapped: SurahSummary[] = qdcRes.chapters.map((ch) => ({
      nomor: ch.id ?? 0,
      nama: ch.name_arabic ?? '',
      namaLatin: ch.name_simple ?? '',
      jumlahAyat: ch.verses_count ?? 0,
      tempatTurun: ch.revelation_place === 'madinah' ? 'Madinah' : 'Mekah',
      arti: ch.translated_name?.name ?? '',
      pages: ch.pages ?? [1, 1],
      bismillahPre: ch.bismillah_pre ?? (ch.id !== 1 && ch.id !== 9),
    }));
    try {
      localStorage.setItem(SURAH_LIST_KEY, JSON.stringify({ ts: Date.now(), data: mapped }));
    } catch {
      // ignore
    }
    return mapped;
  }

  throw new Error('Tidak dapat memuat daftar surah dari Quran.com. Periksa koneksi internet Anda.');
}

interface RawQuranComWord {
  id?: number;
  position?: number;
  char_type_name?: string;
  text_uthmani?: string;
  text?: string;
  line_number?: number;
  page_number?: number;
}

interface RawQuranComVerse {
  id?: number;
  verse_number?: number;
  verse_key?: string;
  page_number?: number;
  juz_number?: number;
  words?: RawQuranComWord[];
  translations?: Array<{ resource_id?: number; text?: string }>;
}

function mapDirectVerse(v: RawQuranComVerse, latinMap?: Map<number, string>): AyatItem {
  const words: QuranWord[] = Array.isArray(v.words)
    ? v.words.map((w) => ({
        id: w.id ?? 0,
        position: w.position ?? 0,
        char_type_name: w.char_type_name === 'end' ? 'end' : 'word',
        text_uthmani: w.text_uthmani ?? w.text ?? '',
        line_number: w.line_number ?? 1,
        page_number: w.page_number ?? v.page_number ?? 1,
      }))
    : [];
  const verseNum =
    typeof v.verse_number === 'number'
      ? v.verse_number
      : Number((v.verse_key ?? '').split(':')[1] ?? 0);
  const surahNum = Number((v.verse_key ?? '').split(':')[0] ?? 0);
  const rawTrans =
    v.translations?.find((t) => t.resource_id === 33)?.text ?? v.translations?.[0]?.text ?? '';

  return {
    id: v.id ?? 0,
    surahNumber: surahNum,
    verseKey: v.verse_key ?? `${surahNum}:${verseNum}`,
    nomorAyat: verseNum,
    pageNumber: v.page_number ?? words[0]?.page_number ?? 1,
    juzNumber: v.juz_number ?? 1,
    teksArab: words
      .filter((w) => w.char_type_name === 'word')
      .map((w) => w.text_uthmani)
      .join(' '),
    teksLatin: latinMap?.get(verseNum) ?? '',
    teksIndonesia: stripTranslationTags(rawTrans),
    words,
  };
}

export async function fetchSurahDetail(surahNumber: number): Promise<SurahDetail> {
  const memHit = memDetailCache.get(surahNumber);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache_v2__/surah/${surahNumber}`;
  const diskHit = await readCacheStorage<SurahDetail>(cacheKey);
  if (
    diskHit &&
    Array.isArray(diskHit.ayat) &&
    diskHit.ayat.length > 0 &&
    Array.isArray(diskHit.ayat[0]?.words) &&
    diskHit.ayat[0].words.length > 0
  ) {
    memDetailCache.set(surahNumber, diskHit);
    return diskHit;
  }

  // 1. Proxy API combining Quran.com v4 + EQuran.id v2
  const proxyRes = await fetchJsonTimeout<{ data?: SurahDetail }>(
    `/api/quran/surah?number=${surahNumber}`,
    15000
  );
  if (
    proxyRes?.data &&
    Array.isArray(proxyRes.data.ayat) &&
    proxyRes.data.ayat.length > 0 &&
    Array.isArray(proxyRes.data.ayat[0]?.words)
  ) {
    memDetailCache.set(surahNumber, proxyRes.data);
    void writeCacheStorage(cacheKey, proxyRes.data);
    return proxyRes.data;
  }

  // 2. Direct Quran.com API v4 + EQuran.id v2 fallback
  const baseUrl =
    `https://api.quran.com/api/v4/verses/by_chapter/${surahNumber}` +
    `?language=id&words=true&translations=33&word_fields=text_uthmani,line_number,position&per_page=50`;

  const [chapterRes, firstPage, eqRes] = await Promise.all([
    fetchJsonTimeout<{
      chapter?: {
        id?: number;
        revelation_place?: string;
        bismillah_pre?: boolean;
        name_simple?: string;
        name_arabic?: string;
        verses_count?: number;
        pages?: [number, number];
        translated_name?: { name?: string };
      };
    }>(`https://api.quran.com/api/v4/chapters/${surahNumber}?language=id`, 9000),
    fetchJsonTimeout<{
      verses?: RawQuranComVerse[];
      pagination?: { total_pages?: number };
    }>(`${baseUrl}&page=1`, 9000),
    fetchJsonTimeout<{
      data?: {
        deskripsi?: string;
        ayat?: Array<{ nomorAyat?: number; teksLatin?: string }>;
      };
    }>(`https://equran.id/api/v2/surat/${surahNumber}`, 6500),
  ]);

  if (Array.isArray(firstPage?.verses) && firstPage.verses.length > 0) {
    const allRaw = [...firstPage.verses];
    const totalPages = Math.min(20, Math.max(1, firstPage.pagination?.total_pages ?? 1));
    for (let start = 2; start <= totalPages; start += 4) {
      const batch: number[] = [];
      for (let p = start; p < start + 4 && p <= totalPages; p++) batch.push(p);
      const rest = await Promise.all(
        batch.map((p) => fetchJsonTimeout<{ verses?: RawQuranComVerse[] }>(`${baseUrl}&page=${p}`, 9000))
      );
      for (const r of rest) {
        if (Array.isArray(r?.verses)) allRaw.push(...r.verses);
      }
    }
    allRaw.sort((a, b) => (a.verse_number ?? 0) - (b.verse_number ?? 0));

    const latinMap = new Map<number, string>();
    for (const a of eqRes?.data?.ayat ?? []) {
      if (typeof a.nomorAyat === 'number' && a.teksLatin) {
        latinMap.set(a.nomorAyat, a.teksLatin);
      }
    }

    const ch = chapterRes?.chapter;
    const mapped: SurahDetail = {
      nomor: ch?.id ?? surahNumber,
      nama: ch?.name_arabic ?? '',
      namaLatin: ch?.name_simple ?? `Surah ${surahNumber}`,
      jumlahAyat: ch?.verses_count ?? allRaw.length,
      tempatTurun: ch?.revelation_place === 'madinah' ? 'Madinah' : 'Mekah',
      arti: ch?.translated_name?.name ?? '',
      pages: ch?.pages ?? [allRaw[0]?.page_number ?? 1, allRaw[allRaw.length - 1]?.page_number ?? 1],
      bismillahPre: ch?.bismillah_pre ?? (surahNumber !== 1 && surahNumber !== 9),
      deskripsi: stripTranslationTags(eqRes?.data?.deskripsi),
      ayat: allRaw.map((v) => mapDirectVerse(v, latinMap)),
    };

    memDetailCache.set(surahNumber, mapped);
    void writeCacheStorage(cacheKey, mapped);
    return mapped;
  }

  throw new Error(`Gagal memuat Surah ${surahNumber} dari Quran.com API v4.`);
}

export async function fetchMushafPage(pageNumber: number): Promise<MushafPageData> {
  const safePage = Math.max(1, Math.min(604, Math.trunc(pageNumber)));
  const memHit = memPageCache.get(safePage);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache_v2__/page/${safePage}`;
  const diskHit = await readCacheStorage<MushafPageData>(cacheKey);
  if (diskHit && Array.isArray(diskHit.verses) && diskHit.verses.length > 0) {
    memPageCache.set(safePage, diskHit);
    return diskHit;
  }

  const proxyRes = await fetchJsonTimeout<{ data?: MushafPageData }>(
    `/api/quran/surah?page=${safePage}`,
    10000
  );
  if (proxyRes?.data && Array.isArray(proxyRes.data.verses) && proxyRes.data.verses.length > 0) {
    memPageCache.set(safePage, proxyRes.data);
    void writeCacheStorage(cacheKey, proxyRes.data);
    return proxyRes.data;
  }

  const directRes = await fetchJsonTimeout<{ verses?: RawQuranComVerse[] }>(
    `https://api.quran.com/api/v4/verses/by_page/${safePage}?language=id&words=true&translations=33&word_fields=text_uthmani,line_number,position&per_page=50`,
    10000
  );
  if (Array.isArray(directRes?.verses) && directRes.verses.length > 0) {
    const verses = directRes.verses.map((v) => mapDirectVerse(v));
    const pageData: MushafPageData = {
      pageNumber: safePage,
      juzNumber: verses[0]?.juzNumber ?? 1,
      surahIds: Array.from(new Set(verses.map((v) => v.surahNumber).filter((n) => n >= 1))),
      verses,
    };
    memPageCache.set(safePage, pageData);
    void writeCacheStorage(cacheKey, pageData);
    return pageData;
  }

  throw new Error(`Gagal memuat Halaman ${safePage} Mushaf.`);
}

export async function fetchSurahTafsir(surahNumber: number): Promise<TafsirItem[]> {
  const memHit = memTafsirCache.get(surahNumber);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache_v2__/tafsir/${surahNumber}`;
  const diskHit = await readCacheStorage<TafsirItem[]>(cacheKey);
  if (diskHit && diskHit.length > 0) {
    memTafsirCache.set(surahNumber, diskHit);
    return diskHit;
  }

  const serverRes = await fetchJsonTimeout<{ data?: { tafsir?: TafsirItem[] } }>(
    `/api/quran/surah?number=${surahNumber}&tafsir=1`,
    8500
  );
  if (Array.isArray(serverRes?.data?.tafsir) && serverRes.data.tafsir.length > 0) {
    memTafsirCache.set(surahNumber, serverRes.data.tafsir);
    void writeCacheStorage(cacheKey, serverRes.data.tafsir);
    return serverRes.data.tafsir;
  }

  const eqRes = await fetchJsonTimeout<{ data?: { tafsir?: TafsirItem[] } }>(
    `https://equran.id/api/v2/tafsir/${surahNumber}`,
    8500
  );
  if (Array.isArray(eqRes?.data?.tafsir) && eqRes.data.tafsir.length > 0) {
    memTafsirCache.set(surahNumber, eqRes.data.tafsir);
    void writeCacheStorage(cacheKey, eqRes.data.tafsir);
    return eqRes.data.tafsir;
  }

  return [];
}

export async function fetchChapterRecitation(
  reciterId: ReciterId,
  surahId: number
): Promise<ChapterRecitationTiming> {
  const key = `${reciterId}:${surahId}`;
  const memHit = memRecitationCache.get(key);
  if (memHit) return memHit;

  const cacheKey = `/__quran_cache_v2__/recitation/${reciterId}/${surahId}`;
  const diskHit = await readCacheStorage<ChapterRecitationTiming>(cacheKey);
  if (diskHit && diskHit.audio_url) {
    memRecitationCache.set(key, diskHit);
    return diskHit;
  }

  const proxyRes = await fetchJsonTimeout<{ data?: ChapterRecitationTiming }>(
    `/api/quran/surah?recitation=1&reciterId=${reciterId}&surahId=${surahId}`,
    10000
  );
  if (proxyRes?.data?.audio_url) {
    memRecitationCache.set(key, proxyRes.data);
    void writeCacheStorage(cacheKey, proxyRes.data);
    return proxyRes.data;
  }

  const direct = await fetchJsonTimeout<{
    audio_file?: {
      audio_url?: string;
      file_size?: number;
      timestamps?: Array<{
        verse_key?: string;
        timestamp_from?: number;
        timestamp_to?: number;
        duration?: number;
        segments?: unknown[];
      }>;
    };
  }>(
    `https://api.quran.com/api/v4/chapter_recitations/${reciterId}/${surahId}?segments=true`,
    10000
  );

  const audioUrl = direct?.audio_file?.audio_url ?? '';
  if (!audioUrl) {
    throw new Error('Gagal memuat audio murottal surah dari Quran.com API v4.');
  }

  const timestamps: VerseTiming[] = (direct?.audio_file?.timestamps ?? []).map((ts) => {
    const verseNum = Number((ts.verse_key ?? '').split(':')[1] ?? 0);
    const validSegments: VerseTimingSegment[] = [];
    if (Array.isArray(ts.segments)) {
      for (const seg of ts.segments) {
        if (
          Array.isArray(seg) &&
          seg.length >= 3 &&
          typeof seg[0] === 'number' &&
          typeof seg[1] === 'number' &&
          typeof seg[2] === 'number' &&
          Number.isFinite(seg[0]) &&
          Number.isFinite(seg[1]) &&
          Number.isFinite(seg[2])
        ) {
          validSegments.push([seg[0], seg[1], seg[2]]);
        }
      }
    }
    return {
      verse_key: ts.verse_key ?? `${surahId}:${verseNum}`,
      verse_number: verseNum,
      timestamp_from: typeof ts.timestamp_from === 'number' ? ts.timestamp_from : 0,
      timestamp_to: typeof ts.timestamp_to === 'number' ? ts.timestamp_to : 0,
      duration: typeof ts.duration === 'number' ? ts.duration : 0,
      segments: validSegments,
    };
  });

  const normalized: ChapterRecitationTiming = {
    reciter_id: reciterId,
    surah_id: surahId,
    audio_url: audioUrl,
    file_size: direct?.audio_file?.file_size ?? 0,
    has_word_segments: timestamps.some((t) => t.segments.length > 0),
    timestamps,
  };
  memRecitationCache.set(key, normalized);
  void writeCacheStorage(cacheKey, normalized);
  return normalized;
}
