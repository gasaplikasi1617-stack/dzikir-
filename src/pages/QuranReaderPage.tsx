import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/PageShell';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  fetchSurahDetail,
  fetchSurahTafsir,
  QARI_OPTIONS,
  resolveAyahAudioUrl,
  type AyatItem,
  type QariId,
  type SurahDetail,
  type TafsirItem,
} from '../utils/quranApi';
import {
  getBookmarks,
  getLastRead,
  getQuranReaderPrefs,
  recordTilawahAyahRead,
  saveLastRead,
  saveQuranReaderPrefs,
  subscribeQuranState,
  toggleBookmark,
  type QuranLastRead,
  type QuranReaderPrefs,
} from '../utils/quranStorage';

const FONT_CSS_MAP: Record<QuranReaderPrefs['fontFamily'], string> = {
  amiri: "'Amiri', 'Scheherazade New', serif",
  naskh: "'Noto Naskh Arabic', 'Amiri', serif",
  system: 'system-ui, sans-serif',
};

export function QuranReaderPage() {
  const { surahNumber: surahParam } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const surahNum = useMemo(() => {
    const n = Number(surahParam);
    return Number.isInteger(n) && n >= 1 && n <= 114 ? n : 1;
  }, [surahParam]);

  const targetAyatParam = useMemo(() => {
    const a = Number(searchParams.get('ayat'));
    return Number.isInteger(a) && a >= 1 ? a : null;
  }, [searchParams]);

  const [surah, setSurah] = useState<SurahDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [prefs, setPrefs] = useState<QuranReaderPrefs>(() => getQuranReaderPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(() => getLastRead());
  const [bookmarkSet, setBookmarkSet] = useState<Set<string>>(
    () => new Set(getBookmarks().map((b) => b.id))
  );

  // Tafsir state
  const [tafsirMap, setTafsirMap] = useState<Map<number, string>>(new Map());
  const [openTafsirAyat, setOpenTafsirAyat] = useState<number | null>(null);
  const [loadingTafsir, setLoadingTafsir] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAyat, setPlayingAyat] = useState<number | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);

  const ayatRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    return subscribeQuranState(() => {
      setLastRead(getLastRead());
      setBookmarkSet(new Set(getBookmarks().map((b) => b.id)));
      setPrefs(getQuranReaderPrefs());
    });
  }, []);

  const stopAudioPlayer = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setPlayingAyat(null);
    setIsAudioPlaying(false);
    setIsAudioLoading(false);
  }, []);

  // Load surah detail
  useEffect(() => {
    let cancelled = false;
    stopAudioPlayer();
    setLoading(true);
    setError(null);
    setTafsirMap(new Map());
    setOpenTafsirAyat(null);

    fetchSurahDetail(surahNum)
      .then((detail) => {
        if (!cancelled) setSurah(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat surah.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [surahNum, reloadTick, stopAudioPlayer]);

  // Scroll to target ayat when loaded
  useEffect(() => {
    if (!surah || !targetAyatParam) return;
    const timer = window.setTimeout(() => {
      const node = ayatRefs.current[targetAyatParam];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [surah, targetAyatParam]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopAudioPlayer();
    };
  }, [stopAudioPlayer]);

  const playAyat = useCallback(
    (ayat: AyatItem, qariOverride?: QariId) => {
      const url = resolveAyahAudioUrl(ayat, qariOverride ?? prefs.qariId);
      if (!url) {
        showToast('Audio Tidak Tersedia', 'Rekaman murottal ayat ini belum tersedia.');
        return;
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;

      if (playingAyat === ayat.nomorAyat && !el.paused) {
        el.pause();
        setIsAudioPlaying(false);
        return;
      }
      if (playingAyat === ayat.nomorAyat && el.paused && el.src) {
        void el.play().catch(() => {});
        setIsAudioPlaying(true);
        return;
      }

      setPlayingAyat(ayat.nomorAyat);
      setIsAudioLoading(true);
      setIsAudioPlaying(false);
      el.src = url;
      el.load();

      el.onplaying = () => {
        setIsAudioLoading(false);
        setIsAudioPlaying(true);
      };
      el.onpause = () => {
        setIsAudioPlaying(false);
      };
      el.onerror = () => {
        setIsAudioLoading(false);
        setIsAudioPlaying(false);
        showToast('Audio Gagal Diputar', 'Periksa koneksi internet untuk memutar murottal.');
      };
      el.onended = () => {
        if (autoAdvance && surah) {
          const nextIdx = surah.ayat.findIndex((a) => a.nomorAyat === ayat.nomorAyat) + 1;
          if (nextIdx > 0 && nextIdx < surah.ayat.length) {
            const nextAyat = surah.ayat[nextIdx];
            ayatRefs.current[nextAyat.nomorAyat]?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            });
            playAyat(nextAyat, qariOverride);
            return;
          }
        }
        setIsAudioPlaying(false);
        setPlayingAyat(null);
      };

      void el.play().catch(() => {
        setIsAudioLoading(false);
        setIsAudioPlaying(false);
      });
    },
    [prefs.qariId, playingAyat, autoAdvance, surah]
  );

  const handleToggleTafsir = async (ayatNum: number) => {
    if (openTafsirAyat === ayatNum) {
      setOpenTafsirAyat(null);
      return;
    }
    setOpenTafsirAyat(ayatNum);
    if (tafsirMap.size > 0) return;

    setLoadingTafsir(true);
    try {
      const items: TafsirItem[] = await fetchSurahTafsir(surahNum);
      const map = new Map<number, string>();
      for (const item of items) {
        map.set(item.ayat, item.teks);
      }
      setTafsirMap(map);
    } finally {
      setLoadingTafsir(false);
    }
  };

  const handleMarkLastRead = (ayat: AyatItem) => {
    if (!surah) return;
    navigator.vibrate?.(10);
    saveLastRead({
      surahNumber: surah.nomor,
      surahName: surah.namaLatin,
      surahArabic: surah.nama,
      ayatNumber: ayat.nomorAyat,
    });
    recordTilawahAyahRead(1);
    showToast(
      'Terakhir Dibaca Disimpan',
      `QS. ${surah.namaLatin} ayat ${ayat.nomorAyat} ditandai sebagai batas bacaan.`
    );
  };

  const handleToggleBookmark = (ayat: AyatItem) => {
    if (!surah) return;
    navigator.vibrate?.(10);
    const saved = toggleBookmark({
      surahNumber: surah.nomor,
      surahName: surah.namaLatin,
      ayatNumber: ayat.nomorAyat,
      arabicText: ayat.teksArab,
      translationText: ayat.teksIndonesia,
    });
    showToast(
      saved ? 'Ayat Di-bookmark' : 'Bookmark Dihapus',
      saved
        ? `QS. ${surah.namaLatin} ayat ${ayat.nomorAyat} disimpan ke daftar bookmark.`
        : `QS. ${surah.namaLatin} ayat ${ayat.nomorAyat} dihapus dari bookmark.`
    );
  };

  const updatePrefs = (patch: Partial<QuranReaderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveQuranReaderPrefs(next);
  };

  const isDark = prefs.nightMode;
  const currentQariName = QARI_OPTIONS.find((q) => q.id === prefs.qariId)?.name ?? 'Al-Afasy';

  return (
    <PageShell
      title={surah ? `${surah.nomor}. ${surah.namaLatin}` : `Surah ${surahNum}`}
      bgClass={isDark ? 'bg-slate-950' : 'bg-gray-100'}
      onBack={() => navigate('/alquran')}
      actions={
        <div className="flex items-center">
          {surah && (
            <button
              type="button"
              onClick={() => setJumpOpen(true)}
              aria-label="Loncat ke ayat"
              title="Loncat ke ayat"
              className="flex h-10 w-10 items-center justify-center text-white/90 active:bg-white/10"
            >
              <i className="ri-list-ordered" style={{ fontSize: 19 }} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Pengaturan tampilan dan Qari"
            title="Pengaturan Tampilan"
            className="flex h-10 w-10 items-center justify-center text-white/90 active:bg-white/10"
          >
            <i className="ri-settings-3-line" style={{ fontSize: 19, color: GOLD }} />
          </button>
        </div>
      }
    >
      <div className={`space-y-3.5 p-4 ${playingAyat ? 'pb-28' : 'pb-12'}`}>
        {loading && (
          <div
            className={`flex items-center justify-center gap-2 rounded-2xl p-8 text-xs font-semibold shadow-sm ${
              isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-gray-500'
            }`}
          >
            <i className="ri-loader-4-line animate-spin" style={{ fontSize: 18, color: GOLD }} />
            Memuat ayat Surah {surahNum}…
          </div>
        )}

        {!loading && error && (
          <div
            className={`rounded-2xl p-6 text-center shadow-sm ${
              isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-gray-800'
            }`}
          >
            <p className="text-xs font-bold text-amber-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-3 rounded-xl px-4 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: NAVY }}
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && surah && (
          <>
            {/* Surah Header Banner */}
            <div
              className="rounded-2xl p-5 text-center text-white shadow-sm"
              style={{
                background: `linear-gradient(145deg, #0F233D 0%, ${NAVY} 62%, #059669 100%)`,
              }}
            >
              <p
                className="text-3xl font-bold"
                style={{ fontFamily: "'Amiri', serif", color: GOLD }}
              >
                {surah.nama}
              </p>
              <h2 className="mt-1 text-lg font-black">{surah.namaLatin}</h2>
              <p className="mt-0.5 text-xs text-white/85">
                {surah.arti ? `${surah.arti} · ` : ''}
                {surah.tempatTurun} · <span className="tabular-nums">{surah.jumlahAyat} ayat</span>
              </p>

              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (surah.ayat.length > 0) {
                      setAutoAdvance(true);
                      playAyat(surah.ayat[0]);
                    }
                  }}
                  className="flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold active:scale-95"
                  style={{ backgroundColor: GOLD, color: NAVY }}
                >
                  <i
                    className={
                      isAudioPlaying && playingAyat !== null
                        ? 'ri-pause-fill'
                        : 'ri-play-fill'
                    }
                    style={{ fontSize: 16 }}
                  />
                  {isAudioPlaying && playingAyat !== null ? 'Jeda Murottal' : 'Putar Surah'}
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-bold text-white active:scale-95"
                >
                  <i className="ri-moon-line" style={{ fontSize: 15 }} />
                  Tampilan
                </button>
              </div>

              {surah.nomor !== 1 && surah.nomor !== 9 && (
                <p
                  dir="rtl"
                  className="mt-4 border-t border-white/15 pt-3 text-xl font-semibold text-white/95"
                  style={{ fontFamily: "'Amiri', serif" }}
                >
                  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                </p>
              )}
            </div>

            {/* Ayah List */}
            <div className="space-y-3">
              {surah.ayat.map((ayat) => {
                const bmKey = `${surah.nomor}:${ayat.nomorAyat}`;
                const isBookmarked = bookmarkSet.has(bmKey);
                const isLastRead =
                  lastRead?.surahNumber === surah.nomor &&
                  lastRead?.ayatNumber === ayat.nomorAyat;
                const isCurrentPlaying = playingAyat === ayat.nomorAyat;
                const isTargetHighlight = targetAyatParam === ayat.nomorAyat;
                const tafsirOpen = openTafsirAyat === ayat.nomorAyat;
                const tafsirText = tafsirMap.get(ayat.nomorAyat);

                return (
                  <div
                    key={ayat.nomorAyat}
                    ref={(el) => {
                      ayatRefs.current[ayat.nomorAyat] = el;
                    }}
                    className={`rounded-2xl p-4 shadow-sm transition-colors ${
                      isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-gray-800'
                    }`}
                    style={
                      isCurrentPlaying || isTargetHighlight
                        ? { boxShadow: `0 0 0 2px ${GOLD}` }
                        : undefined
                    }
                  >
                    {/* Ayah Top Action Row */}
                    <div
                      className={`flex items-center justify-between gap-2 border-b pb-2.5 ${
                        isDark ? 'border-slate-800' : 'border-gray-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black tabular-nums"
                          style={
                            isLastRead
                              ? { backgroundColor: GOLD, color: NAVY }
                              : {
                                  backgroundColor: isDark ? '#1E293B' : '#EEF3F9',
                                  color: isDark ? GOLD : NAVY,
                                }
                          }
                        >
                          {ayat.nomorAyat}
                        </span>
                        {isLastRead && (
                          <span
                            className="text-[11px] font-bold"
                            style={{ color: isDark ? GOLD : '#92400E' }}
                          >
                            Terakhir Dibaca
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => playAyat(ayat)}
                          aria-label={`Putar ayat ${ayat.nomorAyat}`}
                          title="Putar Murottal"
                          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors active:scale-90"
                          style={{
                            color: isCurrentPlaying
                              ? '#059669'
                              : isDark
                                ? '#CBD5E1'
                                : NAVY,
                          }}
                        >
                          <i
                            className={
                              isCurrentPlaying && isAudioLoading
                                ? 'ri-loader-4-line animate-spin'
                                : isCurrentPlaying && isAudioPlaying
                                  ? 'ri-pause-circle-fill'
                                  : 'ri-play-circle-line'
                            }
                            style={{ fontSize: 20 }}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(ayat)}
                          aria-label={`Bookmark ayat ${ayat.nomorAyat}`}
                          title="Simpan Bookmark"
                          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors active:scale-90"
                          style={{
                            color: isBookmarked
                              ? GOLD
                              : isDark
                                ? '#CBD5E1'
                                : '#64748B',
                          }}
                        >
                          <i
                            className={isBookmarked ? 'ri-bookmark-fill' : 'ri-bookmark-line'}
                            style={{ fontSize: 19 }}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMarkLastRead(ayat)}
                          aria-label={`Tandai terakhir dibaca ayat ${ayat.nomorAyat}`}
                          title="Tandai Terakhir Dibaca"
                          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors active:scale-90"
                          style={{
                            color: isLastRead
                              ? '#059669'
                              : isDark
                                ? '#CBD5E1'
                                : '#64748B',
                          }}
                        >
                          <i
                            className={isLastRead ? 'ri-pushpin-fill' : 'ri-pushpin-line'}
                            style={{ fontSize: 19 }}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleTafsir(ayat.nomorAyat)}
                          aria-label={`Tafsir ayat ${ayat.nomorAyat}`}
                          title="Tafsir Kemenag"
                          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors active:scale-90"
                          style={{
                            color: tafsirOpen
                              ? GOLD
                              : isDark
                                ? '#CBD5E1'
                                : '#64748B',
                          }}
                        >
                          <i className="ri-book-open-line" style={{ fontSize: 18 }} />
                        </button>
                      </div>
                    </div>

                    {/* Arabic Text */}
                    <p
                      dir="rtl"
                      className="mt-4 text-right leading-[2.15]"
                      style={{
                        fontFamily: FONT_CSS_MAP[prefs.fontFamily],
                        fontSize: prefs.fontSize,
                        color: isDark ? '#F8FAFC' : NAVY,
                      }}
                    >
                      {ayat.teksArab}
                    </p>

                    {/* Latin Transliteration */}
                    {prefs.showLatin && ayat.teksLatin && (
                      <p
                        className={`mt-3 text-xs italic leading-relaxed ${
                          isDark ? 'text-amber-300/90' : 'text-emerald-800'
                        }`}
                      >
                        {ayat.teksLatin}
                      </p>
                    )}

                    {/* Indonesian Translation */}
                    {prefs.showTranslation && ayat.teksIndonesia && (
                      <p
                        className={`mt-2 text-[13px] leading-relaxed ${
                          isDark ? 'text-slate-300' : 'text-gray-600'
                        }`}
                      >
                        {ayat.teksIndonesia}
                      </p>
                    )}

                    {/* Expandable Kemenag Tafsir */}
                    {tafsirOpen && (
                      <div
                        className={`mt-3 rounded-xl p-3.5 text-xs leading-relaxed ${
                          isDark
                            ? 'bg-slate-800 text-slate-200'
                            : 'bg-slate-50 text-gray-700'
                        }`}
                      >
                        <p
                          className="mb-1 text-[11px] font-extrabold"
                          style={{ color: isDark ? GOLD : NAVY }}
                        >
                          Tafsir Ringkas Kemenag (Ayat {ayat.nomorAyat})
                        </p>
                        {loadingTafsir && !tafsirText ? (
                          <p className="text-gray-400">Memuat tafsir…</p>
                        ) : tafsirText ? (
                          <p className="whitespace-pre-line">{tafsirText}</p>
                        ) : (
                          <p className="text-gray-400">
                            Tafsir ayat ini belum tersedia atau sedang gangguan jaringan.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Surah Prev / Next Footer */}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={surah.nomor <= 1}
                onClick={() => navigate(`/alquran/${surah.nomor - 1}`)}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold shadow-sm disabled:opacity-40 ${
                  isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-gray-800'
                }`}
              >
                <i className="ri-arrow-left-s-line" style={{ fontSize: 18 }} />
                Surah Sebelumnya
              </button>
              <button
                type="button"
                disabled={surah.nomor >= 114}
                onClick={() => navigate(`/alquran/${surah.nomor + 1}`)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-40"
                style={{ backgroundColor: NAVY }}
              >
                Surah Selanjutnya
                <i className="ri-arrow-right-s-line" style={{ fontSize: 18 }} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Compact Audio Player Bar (only when active) */}
      {playingAyat !== null && surah && (
        <div
          className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-[430px] -translate-x-1/2 items-center gap-3 border-t px-4 py-2.5 text-white shadow-lg"
          style={{
            backgroundColor: NAVY,
            borderColor: 'rgba(255,255,255,0.12)',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              const current = surah.ayat.find((a) => a.nomorAyat === playingAyat);
              if (current) playAyat(current);
            }}
            aria-label={isAudioPlaying ? 'Jeda audio' : 'Lanjut audio'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: GOLD, color: NAVY }}
          >
            <i
              className={
                isAudioLoading
                  ? 'ri-loader-4-line animate-spin'
                  : isAudioPlaying
                    ? 'ri-pause-fill'
                    : 'ri-play-fill'
              }
              style={{ fontSize: 20 }}
            />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-extrabold">
              QS. {surah.namaLatin} · Ayat {playingAyat}
            </p>
            <p className="truncate text-[11px] text-white/75">{currentQariName}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              const idx = surah.ayat.findIndex((a) => a.nomorAyat === playingAyat);
              if (idx + 1 < surah.ayat.length) {
                const next = surah.ayat[idx + 1];
                ayatRefs.current[next.nomorAyat]?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
                playAyat(next);
              }
            }}
            aria-label="Ayat berikutnya"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white/90 active:bg-white/10"
          >
            <i className="ri-skip-forward-fill" style={{ fontSize: 18 }} />
          </button>

          <button
            type="button"
            onClick={stopAudioPlayer}
            aria-label="Tutup pemutar murottal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white/80 active:bg-white/10"
          >
            <i className="ri-close-line" style={{ fontSize: 20 }} />
          </button>
        </div>
      )}

      {/* Jump to Ayat Modal */}
      {jumpOpen && surah && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45"
          onClick={() => setJumpOpen(false)}
        >
          <div
            className="max-h-[70vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl bg-white p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300" />
            <h3 className="text-base font-extrabold" style={{ color: NAVY }}>
              Loncat ke Ayat ({surah.namaLatin})
            </h3>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {surah.ayat.map((a) => (
                <button
                  key={a.nomorAyat}
                  type="button"
                  onClick={() => {
                    setJumpOpen(false);
                    ayatRefs.current[a.nomorAyat]?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    });
                  }}
                  className="flex h-11 items-center justify-center rounded-xl bg-gray-100 text-xs font-bold tabular-nums active:scale-95"
                  style={{ color: NAVY }}
                >
                  {a.nomorAyat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reader Preferences Sheet */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl bg-white p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold" style={{ color: NAVY }}>
                Tampilan &amp; Qari Murottal
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Tutup"
                className="flex h-10 w-10 items-center justify-center text-gray-400"
              >
                <i className="ri-close-line" style={{ fontSize: 22 }} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Font Size */}
              <div className="flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3">
                <span className="text-xs font-extrabold" style={{ color: NAVY }}>
                  Ukuran Huruf Arab ({prefs.fontSize}px)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ fontSize: Math.max(20, prefs.fontSize - 2) })}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white font-bold shadow-xs"
                    style={{ color: NAVY }}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ fontSize: Math.min(40, prefs.fontSize + 2) })}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white font-bold shadow-xs"
                    style={{ color: NAVY }}
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Font Family */}
              <div className="rounded-2xl bg-gray-50 px-4 py-3">
                <p className="text-xs font-extrabold" style={{ color: NAVY }}>
                  Jenis Huruf Arab
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'amiri', label: 'Amiri' },
                      { id: 'naskh', label: 'Noto Naskh' },
                      { id: 'system', label: 'Sistem' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updatePrefs({ fontFamily: f.id })}
                      className="h-9 rounded-lg text-xs font-bold"
                      style={
                        prefs.fontFamily === f.id
                          ? { backgroundColor: NAVY, color: '#FFFFFF' }
                          : { backgroundColor: '#FFFFFF', color: '#4B5563' }
                      }
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Qari Selection */}
              <div className="rounded-2xl bg-gray-50 px-4 py-3">
                <p className="text-xs font-extrabold" style={{ color: NAVY }}>
                  Pilih Qari Murottal
                </p>
                <div className="mt-2 space-y-1.5">
                  {QARI_OPTIONS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        updatePrefs({ qariId: q.id });
                        if (playingAyat !== null && surah) {
                          const cur = surah.ayat.find((a) => a.nomorAyat === playingAyat);
                          if (cur) playAyat(cur, q.id);
                        }
                      }}
                      className="flex h-10 w-full items-center justify-between rounded-xl px-3 text-xs font-bold"
                      style={
                        prefs.qariId === q.id
                          ? { backgroundColor: NAVY, color: '#FFFFFF' }
                          : { backgroundColor: '#FFFFFF', color: '#374151' }
                      }
                    >
                      <span>{q.name}</span>
                      {prefs.qariId === q.id && (
                        <i className="ri-check-line" style={{ fontSize: 16, color: GOLD }} />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Toggles */}
              {(
                [
                  {
                    key: 'showLatin' as const,
                    label: 'Tampilkan Transliterasi Latin',
                    val: prefs.showLatin,
                  },
                  {
                    key: 'showTranslation' as const,
                    label: 'Tampilkan Terjemahan Indonesia',
                    val: prefs.showTranslation,
                  },
                  {
                    key: 'nightMode' as const,
                    label: 'Mode Baca Malam (Gelap)',
                    val: prefs.nightMode,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => updatePrefs({ [item.key]: !item.val })}
                  className="flex w-full items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-left"
                >
                  <span className="text-xs font-extrabold" style={{ color: NAVY }}>
                    {item.label}
                  </span>
                  <span
                    className="flex h-6 w-11 items-center rounded-full p-0.5 transition-colors"
                    style={{ backgroundColor: item.val ? '#059669' : '#CBD5E1' }}
                  >
                    <span
                      className="h-5 w-5 rounded-full bg-white shadow transition-transform"
                      style={{ transform: item.val ? 'translateX(20px)' : 'translateX(0px)' }}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
