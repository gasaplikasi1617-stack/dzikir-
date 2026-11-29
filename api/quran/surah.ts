interface ApiReq {
  query?: Record<string, string | string[] | undefined>;
}

interface ApiRes {
  status(code: number): ApiRes;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PengingatDzikirPWA/1.0',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const numRaw = readParam(req.query?.number);
  const wantTafsir = readParam(req.query?.tafsir) === '1';

  if (!numRaw) {
    // 1. All 114 Surahs list
    const eq = await fetchJsonWithTimeout<{ code?: number; data?: unknown[] }>(
      'https://equran.id/api/v2/surat',
      6000
    );
    if (eq && Array.isArray(eq.data) && eq.data.length > 0) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json({ provider: 'equran', data: eq.data });
      return;
    }

    const gading = await fetchJsonWithTimeout<{
      data?: Array<{
        number?: number;
        numberOfVerses?: number;
        name?: { short?: string; transliteration?: { id?: string }; translation?: { id?: string } };
        revelation?: { id?: string };
        tafsir?: { id?: string };
      }>;
    }>('https://api.quran.gading.dev/surah', 6000);

    if (gading && Array.isArray(gading.data) && gading.data.length > 0) {
      const mapped = gading.data.map((s) => ({
        nomor: s.number ?? 0,
        nama: s.name?.short ?? '',
        namaLatin: s.name?.transliteration?.id ?? '',
        jumlahAyat: s.numberOfVerses ?? 0,
        tempatTurun: s.revelation?.id ?? '',
        arti: s.name?.translation?.id ?? '',
        deskripsi: s.tafsir?.id ?? '',
        audioFull: {},
      }));
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json({ provider: 'gading', data: mapped });
      return;
    }

    res.status(502).json({ error: 'Gagal memuat daftar surah Al-Qur’an', data: [] });
    return;
  }

  const surahNum = Number(numRaw);
  if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
    res.status(400).json({ error: 'Nomor surah harus antara 1 sampai 114' });
    return;
  }

  if (wantTafsir) {
    const eqTafsir = await fetchJsonWithTimeout<{ code?: number; data?: unknown }>(
      `https://equran.id/api/v2/tafsir/${surahNum}`,
      6500
    );
    if (eqTafsir?.data) {
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json({ provider: 'equran', data: eqTafsir.data });
      return;
    }
    res.status(502).json({ error: 'Tafsir belum tersedia saat ini' });
    return;
  }

  // 2. Surah detail (Arabic + Latin + Indonesian + 6 Qari Audio)
  const eqDetail = await fetchJsonWithTimeout<{ code?: number; data?: Record<string, unknown> }>(
    `https://equran.id/api/v2/surat/${surahNum}`,
    6500
  );
  if (eqDetail?.data && Array.isArray((eqDetail.data as { ayat?: unknown[] }).ayat)) {
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ provider: 'equran', data: eqDetail.data });
    return;
  }

  // Fallback to Quran Gading API
  const gDetail = await fetchJsonWithTimeout<{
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
  }>(`https://api.quran.gading.dev/surah/${surahNum}`, 6500);

  const s = gDetail?.data;
  const verses = s?.verses;
  if (s && Array.isArray(verses)) {
    const mapped = {
      nomor: s.number ?? surahNum,
      nama: s.name?.short ?? '',
      namaLatin: s.name?.transliteration?.id ?? `Surah ${surahNum}`,
      jumlahAyat: s.numberOfVerses ?? verses.length,
      tempatTurun: s.revelation?.id ?? '',
      arti: s.name?.translation?.id ?? '',
      deskripsi: s.tafsir?.id ?? '',
      audioFull: {},
      ayat: verses.map((v) => ({
        nomorAyat: v.number?.inSurah ?? 0,
        teksArab: v.text?.arab ?? '',
        teksLatin: v.text?.transliteration?.en ?? '',
        teksIndonesia: v.translation?.id ?? '',
        audio: (v.audio?.primary ? { '05': v.audio.primary } : {}) as Record<string, string>,
      })),
    };
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ provider: 'gading', data: mapped });
    return;
  }

  res.status(502).json({ error: 'Gagal memuat detail surah Al-Qur’an' });
}
