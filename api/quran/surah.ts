interface ApiReq {
  query?: Record<string, string | string[] | undefined>;
}

interface ApiRes {
  status(code: number): ApiRes;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

interface QuranComWordRaw {
  id?: number;
  position?: number;
  char_type_name?: string;
  text_uthmani?: string;
  text?: string;
  line_number?: number;
  page_number?: number;
}

interface QuranComTranslationRaw {
  resource_id?: number;
  text?: string;
}

interface QuranComVerseRaw {
  id?: number;
  verse_number?: number;
  verse_key?: string;
  page_number?: number;
  juz_number?: number;
  words?: QuranComWordRaw[];
  translations?: QuranComTranslationRaw[];
}

interface QuranComChapterRaw {
  id?: number;
  revelation_place?: string;
  bismillah_pre?: boolean;
  name_simple?: string;
  name_complex?: string;
  name_arabic?: string;
  verses_count?: number;
  pages?: [number, number];
  translated_name?: { name?: string };
}

interface QuranComTimestampRaw {
  verse_key?: string;
  timestamp_from?: number;
  timestamp_to?: number;
  duration?: number;
  segments?: unknown[];
}

const ALLOWED_RECITER_IDS = new Set([7, 1, 6, 3, 4, 5]);
const memoryCache = new Map<string, { ts: number; body: unknown }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function stripTranslationTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8500): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PengingatDzikirPWA/2.0',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function normalizeWord(w: QuranComWordRaw) {
  return {
    id: typeof w.id === 'number' ? w.id : 0,
    position: typeof w.position === 'number' ? w.position : 0,
    char_type_name: w.char_type_name === 'end' ? ('end' as const) : ('word' as const),
    text_uthmani: w.text_uthmani ?? w.text ?? '',
    line_number: typeof w.line_number === 'number' ? w.line_number : 1,
    page_number: typeof w.page_number === 'number' ? w.page_number : 1,
  };
}

function normalizeVerse(v: QuranComVerseRaw, latinByAyah?: Map<number, string>) {
  const words = Array.isArray(v.words) ? v.words.map(normalizeWord) : [];
  const verseNum =
    typeof v.verse_number === 'number'
      ? v.verse_number
      : Number((v.verse_key ?? '').split(':')[1] ?? 0);
  const surahNum = Number((v.verse_key ?? '').split(':')[0] ?? 0);
  const uthmaniText = words
    .filter((w) => w.char_type_name === 'word')
    .map((w) => w.text_uthmani)
    .join(' ');
  const rawTrans =
    v.translations?.find((t) => t.resource_id === 33)?.text ??
    v.translations?.[0]?.text ??
    '';

  return {
    id: v.id ?? 0,
    surahNumber: surahNum,
    verseKey: v.verse_key ?? `${surahNum}:${verseNum}`,
    nomorAyat: verseNum,
    pageNumber: v.page_number ?? words[0]?.page_number ?? 1,
    juzNumber: v.juz_number ?? 1,
    teksArab: uthmaniText,
    teksLatin: latinByAyah?.get(verseNum) ?? '',
    teksIndonesia: stripTranslationTags(rawTrans),
    words,
  };
}

function normalizeChapter(ch: QuranComChapterRaw) {
  return {
    nomor: ch.id ?? 0,
    nama: ch.name_arabic ?? '',
    namaLatin: ch.name_simple ?? '',
    jumlahAyat: ch.verses_count ?? 0,
    tempatTurun: ch.revelation_place === 'madinah' ? 'Madinah' : 'Mekah',
    arti: ch.translated_name?.name ?? '',
    pages: ch.pages ?? [1, 1],
    bismillahPre: ch.bismillah_pre ?? (ch.id !== 1 && ch.id !== 9),
  };
}

async function fetchAllChapterVerses(surahNum: number): Promise<QuranComVerseRaw[] | null> {
  const base =
    `https://api.quran.com/api/v4/verses/by_chapter/${surahNum}` +
    `?language=id&words=true&translations=33&word_fields=text_uthmani,line_number,position&per_page=50`;

  const first = await fetchJsonWithTimeout<{
    verses?: QuranComVerseRaw[];
    pagination?: { total_pages?: number };
  }>(`${base}&page=1`, 9000);

  if (!first || !Array.isArray(first.verses) || first.verses.length === 0) {
    return null;
  }

  const totalPages = Math.min(20, Math.max(1, first.pagination?.total_pages ?? 1));
  if (totalPages === 1) return first.verses;

  const allVerses = [...first.verses];
  for (let start = 2; start <= totalPages; start += 4) {
    const batchPages: number[] = [];
    for (let p = start; p < start + 4 && p <= totalPages; p++) {
      batchPages.push(p);
    }
    const results = await Promise.all(
      batchPages.map((p) =>
        fetchJsonWithTimeout<{ verses?: QuranComVerseRaw[] }>(`${base}&page=${p}`, 9000)
      )
    );
    for (const r of results) {
      if (Array.isArray(r?.verses)) {
        allVerses.push(...r.verses);
      }
    }
  }

  allVerses.sort((a, b) => (a.verse_number ?? 0) - (b.verse_number ?? 0));
  return allVerses;
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const recitationFlag = readParam(req.query?.recitation) === '1';
  const pageRaw = readParam(req.query?.page).trim();
  const numRaw = readParam(req.query?.number).trim();
  const wantTafsir = readParam(req.query?.tafsir) === '1';

  // 1. Murottal Follow Mode: GET /chapter_recitations/{reciterId}/{surahId}?segments=true
  if (recitationFlag) {
    const reciterId = Number(readParam(req.query?.reciterId));
    const surahId = Number(readParam(req.query?.surahId));
    if (!Number.isInteger(reciterId) || !ALLOWED_RECITER_IDS.has(reciterId)) {
      res.status(400).json({ error: 'Reciter ID tidak valid' });
      return;
    }
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
      res.status(400).json({ error: 'Surah ID harus 1..114' });
      return;
    }

    const cacheKey = `rec:${reciterId}:${surahId}`;
    const hit = memoryCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(hit.body);
      return;
    }

    const qdc = await fetchJsonWithTimeout<{
      audio_file?: {
        audio_url?: string;
        file_size?: number;
        timestamps?: QuranComTimestampRaw[];
      };
    }>(
      `https://api.quran.com/api/v4/chapter_recitations/${reciterId}/${surahId}?segments=true`,
      9000
    );

    const audioUrl = qdc?.audio_file?.audio_url ?? '';
    if (!audioUrl) {
      res.status(502).json({ error: 'Audio murottal surah belum tersedia untuk qari ini.' });
      return;
    }

    const rawTimestamps = Array.isArray(qdc?.audio_file?.timestamps)
      ? qdc.audio_file.timestamps
      : [];

    const timestamps = rawTimestamps.map((ts) => {
      const verseNum = Number((ts.verse_key ?? '').split(':')[1] ?? 0);
      const validSegments: Array<[number, number, number]> = [];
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

    const hasWordSegments = timestamps.some((t) => t.segments.length > 0);
    const body = {
      provider: 'quran.com-v4',
      data: {
        reciter_id: reciterId,
        surah_id: surahId,
        audio_url: audioUrl,
        file_size: qdc?.audio_file?.file_size ?? 0,
        has_word_segments: hasWordSegments,
        timestamps,
      },
    };
    memoryCache.set(cacheKey, { ts: Date.now(), body });
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json(body);
    return;
  }

  // 2. Madinah Mushaf 15-line Page lookup (1..604)
  if (pageRaw) {
    const pageNum = Number(pageRaw);
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 604) {
      res.status(400).json({ error: 'Nomor halaman Mushaf harus antara 1 sampai 604' });
      return;
    }

    const cacheKey = `page:${pageNum}`;
    const hit = memoryCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(hit.body);
      return;
    }

    const pageRes = await fetchJsonWithTimeout<{ verses?: QuranComVerseRaw[] }>(
      `https://api.quran.com/api/v4/verses/by_page/${pageNum}?language=id&words=true&translations=33&word_fields=text_uthmani,line_number,position&per_page=50`,
      9000
    );

    if (!Array.isArray(pageRes?.verses) || pageRes.verses.length === 0) {
      res.status(502).json({ error: `Gagal memuat Halaman ${pageNum} Mushaf.` });
      return;
    }

    const verses = pageRes.verses.map((v) => normalizeVerse(v));
    const surahIds = Array.from(new Set(verses.map((v) => v.surahNumber).filter((n) => n >= 1)));

    // Fetch EQuran Latin transliteration for surahs appearing on this page (best effort)
    const latinByKey = new Map<string, string>();
    await Promise.all(
      surahIds.map(async (sid) => {
        const eq = await fetchJsonWithTimeout<{
          data?: { ayat?: Array<{ nomorAyat?: number; teksLatin?: string }> };
        }>(`https://equran.id/api/v2/surat/${sid}`, 5000);
        for (const a of eq?.data?.ayat ?? []) {
          if (typeof a.nomorAyat === 'number' && a.teksLatin) {
            latinByKey.set(`${sid}:${a.nomorAyat}`, a.teksLatin);
          }
        }
      })
    );

    const enrichedVerses = verses.map((v) => ({
      ...v,
      teksLatin: latinByKey.get(v.verseKey) ?? v.teksLatin,
    }));

    const body = {
      provider: 'quran.com-v4',
      data: {
        pageNumber: pageNum,
        juzNumber: enrichedVerses[0]?.juzNumber ?? 1,
        surahIds,
        verses: enrichedVerses,
      },
    };
    memoryCache.set(cacheKey, { ts: Date.now(), body });
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json(body);
    return;
  }

  // 3. All 114 Chapters list (Quran.com API v4)
  if (!numRaw) {
    const cacheKey = 'chapters';
    const hit = memoryCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(hit.body);
      return;
    }

    const qdc = await fetchJsonWithTimeout<{ chapters?: QuranComChapterRaw[] }>(
      'https://api.quran.com/api/v4/chapters?language=id',
      8500
    );
    if (Array.isArray(qdc?.chapters) && qdc.chapters.length > 0) {
      const body = {
        provider: 'quran.com-v4',
        data: qdc.chapters.map(normalizeChapter),
      };
      memoryCache.set(cacheKey, { ts: Date.now(), body });
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(body);
      return;
    }

    res.status(502).json({ error: 'Gagal memuat daftar 114 surah dari Quran.com API v4', data: [] });
    return;
  }

  const surahNum = Number(numRaw);
  if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
    res.status(400).json({ error: 'Nomor surah harus antara 1 sampai 114' });
    return;
  }

  // 4. Tafsir Kemenag (EQuran.id API v2)
  if (wantTafsir) {
    const cacheKey = `tafsir:${surahNum}`;
    const hit = memoryCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(hit.body);
      return;
    }

    const eqTafsir = await fetchJsonWithTimeout<{ code?: number; data?: unknown }>(
      `https://equran.id/api/v2/tafsir/${surahNum}`,
      8500
    );
    if (eqTafsir?.data) {
      const body = { provider: 'equran.id-v2', data: eqTafsir.data };
      memoryCache.set(cacheKey, { ts: Date.now(), body });
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(body);
      return;
    }
    res.status(502).json({ error: 'Tafsir Kemenag belum tersedia saat ini' });
    return;
  }

  // 5. Full Surah Detail: Verified Rasm Utsmani words + 15-line Madinah Mushaf + Kemenag ID translation (Quran.com v4) + Latin (EQuran.id v2)
  const cacheKey = `surah:${surahNum}`;
  const hit = memoryCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json(hit.body);
    return;
  }

  const [chapterRes, versesRaw, eqSurah] = await Promise.all([
    fetchJsonWithTimeout<{ chapter?: QuranComChapterRaw }>(
      `https://api.quran.com/api/v4/chapters/${surahNum}?language=id`,
      8500
    ),
    fetchAllChapterVerses(surahNum),
    fetchJsonWithTimeout<{
      data?: {
        deskripsi?: string;
        ayat?: Array<{ nomorAyat?: number; teksLatin?: string }>;
      };
    }>(`https://equran.id/api/v2/surat/${surahNum}`, 6000),
  ]);

  if (!versesRaw || versesRaw.length === 0) {
    res.status(502).json({ error: `Gagal memuat Surah ${surahNum} dari Quran.com API v4.` });
    return;
  }

  const latinMap = new Map<number, string>();
  for (const a of eqSurah?.data?.ayat ?? []) {
    if (typeof a.nomorAyat === 'number' && a.teksLatin) {
      latinMap.set(a.nomorAyat, a.teksLatin);
    }
  }

  const chapterMeta = chapterRes?.chapter
    ? normalizeChapter(chapterRes.chapter)
    : {
        nomor: surahNum,
        nama: '',
        namaLatin: `Surah ${surahNum}`,
        jumlahAyat: versesRaw.length,
        tempatTurun: '',
        arti: '',
        pages: [versesRaw[0]?.page_number ?? 1, versesRaw[versesRaw.length - 1]?.page_number ?? 1] as [
          number,
          number,
        ],
        bismillahPre: surahNum !== 1 && surahNum !== 9,
      };

  const body = {
    provider: 'quran.com-v4+equran.id-v2',
    data: {
      ...chapterMeta,
      deskripsi: stripTranslationTags(eqSurah?.data?.deskripsi),
      ayat: versesRaw.map((v) => normalizeVerse(v, latinMap)),
    },
  };

  memoryCache.set(cacheKey, { ts: Date.now(), body });
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  res.status(200).json(body);
}
