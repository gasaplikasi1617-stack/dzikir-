import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Download,
  Loader2,
  MapPin,
  Pause,
  PauseCircle,
  Play,
  PlayCircle,
  RefreshCw,
  Repeat2,
  Settings,
  Square,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/PageShell';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  ACTIVE_RECITATIONS,
  buildEveryAyahUrl,
  fetchChapterRecitation,
  fetchMushafPage,
  fetchSurahDetail,
  fetchSurahTafsir,
  getRecitationById,
  type AyatItem,
  type ChapterRecitationTiming,
  type MushafPageData,
  type QuranWord,
  type ReciterId,
  type SurahDetail,
  type TafsirItem,
} from '../utils/quranApi';
import { reportDzikirCompletion } from '../utils/misykatApi';
import { toDateKey } from '../utils/prayerAndHijri';
import {
  flushVisitDurationNow,
  pulseActiveVisit,
  setAnalyticsMediaActive,
} from '../utils/visitorAnalytics';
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
  uthmani: "'Scheherazade New', 'Amiri', serif",
  amiri: "'Amiri', 'Scheherazade New', serif",
  naskh: "'Noto Naskh Arabic', 'Amiri', serif",
};

const REPEAT_PRESETS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1x' },
  { value: 3, label: '3x' },
  { value: 5, label: '5x' },
  { value: 10, label: '10x' },
  { value: 0, label: 'Loop' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25] as const;

function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface MushafPageGroup {
  pageNumber: number;
  juzNumber: number;
  lines: Array<{
    lineNumber: number;
    items: Array<{ verse: AyatItem; word: QuranWord }>;
  }>;
}

function buildMushafPageGroups(verses: AyatItem[]): MushafPageGroup[] {
  const byPage = new Map<number, { juzNumber: number; byLine: Map<number, Array<{ verse: AyatItem; word: QuranWord }>> }>();

  for (const verse of verses) {
    for (const word of verse.words) {
      const pageNum = word.page_number || verse.pageNumber || 1;
      const lineNum = word.line_number || 1;
      let pageEntry = byPage.get(pageNum);
      if (!pageEntry) {
        pageEntry = { juzNumber: verse.juzNumber, byLine: new Map() };
        byPage.set(pageNum, pageEntry);
      }
      let lineItems = pageEntry.byLine.get(lineNum);
      if (!lineItems) {
        lineItems = [];
        pageEntry.byLine.set(lineNum, lineItems);
      }
      lineItems.push({ verse, word });
    }
  }

  return Array.from(byPage.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pageNumber, entry]) => ({
      pageNumber,
      juzNumber: entry.juzNumber,
      lines: Array.from(entry.byLine.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([lineNumber, items]) => ({ lineNumber, items })),
    }));
}

export function QuranReaderPage() {
  const { surahNumber: surahParam, pageNumber: pageParam } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isDirectPageMode = Boolean(pageParam);
  const mushafPageNum = useMemo(() => {
    const p = Number(pageParam);
    return Number.isInteger(p) && p >= 1 && p <= 604 ? p : 1;
  }, [pageParam]);

  const surahNum = useMemo(() => {
    const n = Number(surahParam);
    return Number.isInteger(n) && n >= 1 && n <= 114 ? n : 1;
  }, [surahParam]);

  const targetAyatParam = useMemo(() => {
    const a = Number(searchParams.get('ayat'));
    return Number.isInteger(a) && a >= 1 ? a : null;
  }, [searchParams]);

  const [surah, setSurah] = useState<SurahDetail | null>(null);
  const [pageData, setPageData] = useState<MushafPageData | null>(null);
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

  // Tafsir Kemenag (EQuran.id v2)
  const [tafsirMap, setTafsirMap] = useState<Map<number, string>>(new Map());
  const [openTafsirAyat, setOpenTafsirAyat] = useState<number | null>(null);
  const [loadingTafsir, setLoadingTafsir] = useState(false);

  // Selected verse quick inspector in Mushaf 15-line mode
  const [inspectedVerse, setInspectedVerse] = useState<AyatItem | null>(null);

  // --- Murottal Follow Mode (Quran.com v4 chapter_recitations + segments) ---
  const followAudioRef = useRef<HTMLAudioElement | null>(null);
  const [followTiming, setFollowTiming] = useState<ChapterRecitationTiming | null>(null);
  const [followLoading, setFollowLoading] = useState(false);
  const [followPlaying, setFollowPlaying] = useState(false);
  const [followProgressMs, setFollowProgressMs] = useState(0);
  const [followDurationMs, setFollowDurationMs] = useState(0);
  const [activeFollowAyat, setActiveFollowAyat] = useState<number | null>(null);
  const [activeFollowWordPos, setActiveFollowWordPos] = useState<number | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const followTimingRef = useRef<ChapterRecitationTiming | null>(null);
  const autoScrollRef = useRef(prefs.autoScrollFollow);
  autoScrollRef.current = prefs.autoScrollFollow;
  const lastScrolledAyatRef = useRef<number | null>(null);

  // --- Mode Hafalan / Ulangi Ayat (EveryAyah per-ayah MP3) ---
  const hafalanAudioRef = useRef<HTMLAudioElement | null>(null);
  const [hafalanVerse, setHafalanVerse] = useState<AyatItem | null>(null);
  const [hafalanPlaying, setHafalanPlaying] = useState(false);
  const [hafalanLoading, setHafalanLoading] = useState(false);
  const [hafalanRepeatTarget, setHafalanRepeatTarget] = useState<number>(3); // 0 = infinity loop
  const [hafalanCurrentLoop, setHafalanCurrentLoop] = useState<number>(1);
  const [hafalanAutoAdvance, setHafalanAutoAdvance] = useState<boolean>(false);

  const ayatRefs = useRef<Record<string, HTMLElement | null>>({});
  const surahEndSentinelRef = useRef<HTMLDivElement | null>(null);
  const isAudioPlayingRef = useRef(false);
  isAudioPlayingRef.current = followPlaying || hafalanPlaying;
  const syncActiveAudioProgressRef = useRef<() => void>(() => {});
  const lastAudioSyncTickRef = useRef(0);

  useEffect(() => {
    setAnalyticsMediaActive(followPlaying || hafalanPlaying);
    return () => {
      setAnalyticsMediaActive(false);
    };
  }, [followPlaying, hafalanPlaying]);

  useEffect(() => {
    return subscribeQuranState(() => {
      setLastRead(getLastRead());
      setBookmarkSet(new Set(getBookmarks().map((b) => b.id)));
      setPrefs(getQuranReaderPrefs());
    });
  }, []);

  const activeReciter = useMemo(() => getRecitationById(prefs.reciterId), [prefs.reciterId]);
  const effectiveViewMode: 'ayah' | 'mushaf' = isDirectPageMode ? 'mushaf' : prefs.viewMode;

  const stopFollowAudio = useCallback(() => {
    const el = followAudioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setFollowPlaying(false);
    setFollowLoading(false);
    setActiveFollowAyat(null);
    setActiveFollowWordPos(null);
    setFollowProgressMs(0);
    lastScrolledAyatRef.current = null;
  }, []);

  const stopHafalanAudio = useCallback(() => {
    const el = hafalanAudioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setHafalanPlaying(false);
    setHafalanLoading(false);
    setHafalanVerse(null);
    setHafalanCurrentLoop(1);
  }, []);

  // Load Surah OR Direct Mushaf Page
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOpenTafsirAyat(null);
    setInspectedVerse(null);
    setTafsirMap(new Map());
    setFollowTiming(null);
    followTimingRef.current = null;
    stopFollowAudio();
    stopHafalanAudio();

    if (isDirectPageMode) {
      setSurah(null);
      fetchMushafPage(mushafPageNum)
        .then((data) => {
          if (cancelled) return;
          setPageData(data);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Gagal memuat halaman Mushaf.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setPageData(null);
      fetchSurahDetail(surahNum)
        .then((data) => {
          if (cancelled) return;
          setSurah(data);
          const initialAyat = targetAyatParam ?? 1;
          saveLastRead({
            surahNumber: data.nomor,
            surahName: data.namaLatin,
            surahArabic: data.nama,
            ayatNumber: initialAyat,
          });
          recordTilawahAyahRead(1);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Gagal memuat surah.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isDirectPageMode, mushafPageNum, surahNum, targetAyatParam, reloadTick, stopFollowAudio, stopHafalanAudio]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopFollowAudio();
      stopHafalanAudio();
    };
  }, [stopFollowAudio, stopHafalanAudio]);

  // Track active visible/audio reading time (akumulasi harian min. 2 menit / 120 detik) -> lapor komunitas
  useEffect(() => {
    const MIN_READ_MS = 120_000;
    const todayKey = toDateKey(new Date());
    const storageKey = `quran_active_read_ms:${todayKey}`;

    const readStoredMs = (): number => {
      try {
        const val = Number(localStorage.getItem(storageKey) ?? 0);
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch {
        return 0;
      }
    };

    const writeStoredMs = (ms: number) => {
      try {
        localStorage.setItem(storageKey, String(Math.round(ms)));
      } catch {
        // ignore storage errors
      }
    };

    let accumulatedMs = readStoredMs();
    let visibleSince: number | null =
      document.visibilityState === 'visible' || isAudioPlayingRef.current ? Date.now() : null;
    let reported = false;
    let lastInteractionAtMs = 0;

    const triggerCompleted = () => {
      if (reported) return;
      reported = true;
      void reportDzikirCompletion('quran', todayKey);
      flushVisitDurationNow();
    };

    const resumeIfActive = () => {
      if (
        visibleSince === null &&
        (document.visibilityState === 'visible' || isAudioPlayingRef.current)
      ) {
        visibleSince = Date.now();
      }
    };

    const checkAndReport = () => {
      resumeIfActive();
      const liveMs = visibleSince !== null ? Date.now() - visibleSince : 0;
      const totalMs = accumulatedMs + liveMs;
      writeStoredMs(totalMs);
      if (isAudioPlayingRef.current) {
        pulseActiveVisit(0);
      }
      if (!reported && totalMs >= MIN_READ_MS) {
        triggerCompleted();
      }
    };
    syncActiveAudioProgressRef.current = checkAndReport;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' || isAudioPlayingRef.current) {
        if (visibleSince === null) visibleSince = Date.now();
      } else if (visibleSince !== null) {
        accumulatedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      checkAndReport();
    };

    const handleInteraction = () => {
      const now = Date.now();
      if (now - lastInteractionAtMs < 2000) return;
      lastInteractionAtMs = now;
      resumeIfActive();
    };

    checkAndReport();
    const intervalId = window.setInterval(checkAndReport, 5000);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleInteraction);
    window.addEventListener('pageshow', handleInteraction);
    window.addEventListener('scroll', handleInteraction, { passive: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true });
    window.addEventListener('touchstart', handleInteraction, { passive: true });

    let endObserver: IntersectionObserver | null = null;
    const endEl = surahEndSentinelRef.current;
    if (endEl && typeof IntersectionObserver === 'function') {
      endObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            checkAndReport();
            flushVisitDurationNow();
          }
        },
        { threshold: 0.1 }
      );
      endObserver.observe(endEl);
    }

    return () => {
      syncActiveAudioProgressRef.current = () => {};
      window.clearInterval(intervalId);
      endObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleInteraction);
      window.removeEventListener('pageshow', handleInteraction);
      window.removeEventListener('scroll', handleInteraction);
      window.removeEventListener('pointerdown', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
      if (visibleSince !== null) {
        accumulatedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      checkAndReport();
      flushVisitDurationNow();
    };
  }, [surah?.nomor, mushafPageNum, loading]);

  // Scroll to ?ayat=... once loaded
  useEffect(() => {
    if (!surah || !targetAyatParam) return;
    const t = window.setTimeout(() => {
      const node = ayatRefs.current[`${surah.nomor}:${targetAyatParam}`];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 260);
    return () => window.clearTimeout(t);
  }, [surah, targetAyatParam, effectiveViewMode]);

  const activeVerses: AyatItem[] = useMemo(() => {
    if (isDirectPageMode) return pageData?.verses ?? [];
    return surah?.ayat ?? [];
  }, [isDirectPageMode, pageData, surah]);

  const mushafPages: MushafPageGroup[] = useMemo(() => {
    if (effectiveViewMode !== 'mushaf') return [];
    return buildMushafPageGroups(activeVerses);
  }, [effectiveViewMode, activeVerses]);

  // --- Murottal Follow Mode handlers ---
  const startFollowMode = useCallback(
    async (seekAyat?: number, overrideReciterId?: ReciterId) => {
      const targetSurah = isDirectPageMode
        ? activeVerses[0]?.surahNumber ?? 1
        : surah?.nomor ?? surahNum;
      const useReciterId = overrideReciterId ?? prefs.reciterId;

      stopHafalanAudio();

      try {
        setFollowLoading(true);
        let timing = followTimingRef.current;
        if (!timing || timing.reciter_id !== useReciterId || timing.surah_id !== targetSurah) {
          timing = await fetchChapterRecitation(useReciterId, targetSurah);
          followTimingRef.current = timing;
          setFollowTiming(timing);
        }

        const audio = followAudioRef.current;
        if (!audio) return;

        if (audio.src !== timing.audio_url) {
          audio.src = timing.audio_url;
        }
        audio.playbackRate = playbackSpeed;

        if (typeof seekAyat === 'number') {
          const ts = timing.timestamps.find((t) => t.verse_number === seekAyat);
          if (ts) {
            audio.currentTime = ts.timestamp_from / 1000;
            setFollowProgressMs(ts.timestamp_from);
            setActiveFollowAyat(ts.verse_number);
          }
        }

        await audio.play();
        setFollowPlaying(true);
      } catch (err) {
        setFollowPlaying(false);
        showToast(
          err instanceof Error ? err.message : 'Gagal memutar murottal follow mode.'
        );
      } finally {
        setFollowLoading(false);
      }
    },
    [isDirectPageMode, activeVerses, surah, surahNum, prefs.reciterId, playbackSpeed, stopHafalanAudio]
  );

  const toggleFollowPlayPause = useCallback(() => {
    const audio = followAudioRef.current;
    if (!audio || !audio.src) {
      void startFollowMode();
      return;
    }
    if (audio.paused) {
      stopHafalanAudio();
      audio.playbackRate = playbackSpeed;
      void audio.play().then(() => setFollowPlaying(true)).catch(() => {
        showToast('Tidak dapat melanjutkan audio.');
      });
    } else {
      audio.pause();
      setFollowPlaying(false);
    }
  }, [startFollowMode, stopHafalanAudio, playbackSpeed]);

  // timeupdate listener for active ayah + active word segment highlight + smooth auto-scroll
  const handleFollowTimeUpdate = useCallback(() => {
    const audio = followAudioRef.current;
    const timing = followTimingRef.current;
    if (!audio || !timing) return;

    const ms = audio.currentTime * 1000;
    setFollowProgressMs(ms);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setFollowDurationMs(audio.duration * 1000);
    }

    const tsList = timing.timestamps;
    if (tsList.length === 0) return;

    let currentTs = tsList.find((t) => ms >= t.timestamp_from && ms < t.timestamp_to);
    if (!currentTs) {
      // Fallback: pick last timestamp that has already started
      for (let i = tsList.length - 1; i >= 0; i--) {
        if (ms >= tsList[i].timestamp_from) {
          currentTs = tsList[i];
          break;
        }
      }
    }

    if (!currentTs) {
      setActiveFollowAyat(null);
      setActiveFollowWordPos(null);
      return;
    }

    setActiveFollowAyat(currentTs.verse_number);

    // Per-word highlight ONLY if API returned real segments for this reciter/verse
    if (timing.has_word_segments && currentTs.segments.length > 0) {
      const segMatch = currentTs.segments.find(([, startMs, endMs]) => ms >= startMs && ms < endMs);
      setActiveFollowWordPos(segMatch ? segMatch[0] : null);
    } else {
      setActiveFollowWordPos(null);
    }

    // Smooth auto-scroll on ayah change
    if (autoScrollRef.current && lastScrolledAyatRef.current !== currentTs.verse_number) {
      lastScrolledAyatRef.current = currentTs.verse_number;
      const el = ayatRefs.current[`${timing.surah_id}:${currentTs.verse_number}`];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, []);

  // Keep playbackRate synced
  useEffect(() => {
    if (followAudioRef.current) {
      followAudioRef.current.playbackRate = playbackSpeed;
    }
    if (hafalanAudioRef.current) {
      hafalanAudioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // --- Mode Hafalan / Ulangi Ayat (EveryAyah) handlers ---
  const playHafalanVerse = useCallback(
    async (verse: AyatItem, reciterOverrideId?: ReciterId) => {
      stopFollowAudio();
      const reciter = getRecitationById(reciterOverrideId ?? prefs.reciterId);
      const url = buildEveryAyahUrl(reciter, verse.surahNumber, verse.nomorAyat);

      const audio = hafalanAudioRef.current;
      if (!audio) return;

      setHafalanVerse(verse);
      setHafalanCurrentLoop(1);
      setHafalanLoading(true);
      try {
        audio.src = url;
        audio.playbackRate = playbackSpeed;
        await audio.play();
        setHafalanPlaying(true);

        const node = ayatRefs.current[verse.verseKey];
        if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        setHafalanPlaying(false);
        showToast(`Audio ayat EveryAyah (${reciter.reciter_name}) gagal dimuat.`);
      } finally {
        setHafalanLoading(false);
      }
    },
    [prefs.reciterId, playbackSpeed, stopFollowAudio]
  );

  const handleHafalanEnded = useCallback(() => {
    if (!hafalanVerse) return;
    const isInfinite = hafalanRepeatTarget === 0;
    if (isInfinite || hafalanCurrentLoop < hafalanRepeatTarget) {
      const nextCount = hafalanCurrentLoop + 1;
      setHafalanCurrentLoop(nextCount);
      const audio = hafalanAudioRef.current;
      if (audio) {
        audio.currentTime = 0;
        void audio.play().catch(() => setHafalanPlaying(false));
      }
      return;
    }

    if (hafalanAutoAdvance) {
      const idx = activeVerses.findIndex((v) => v.verseKey === hafalanVerse.verseKey);
      if (idx >= 0 && idx + 1 < activeVerses.length) {
        void playHafalanVerse(activeVerses[idx + 1]);
        return;
      }
    }

    setHafalanPlaying(false);
    setHafalanCurrentLoop(1);
  }, [
    hafalanVerse,
    hafalanRepeatTarget,
    hafalanCurrentLoop,
    hafalanAutoAdvance,
    activeVerses,
    playHafalanVerse,
  ]);

  // --- Tafsir Kemenag (EQuran.id v2) ---
  const handleToggleTafsir = useCallback(
    async (verse: AyatItem) => {
      if (openTafsirAyat === verse.nomorAyat) {
        setOpenTafsirAyat(null);
        return;
      }
      setOpenTafsirAyat(verse.nomorAyat);
      if (tafsirMap.has(verse.nomorAyat)) return;

      setLoadingTafsir(true);
      try {
        const items: TafsirItem[] = await fetchSurahTafsir(verse.surahNumber);
        const nextMap = new Map(tafsirMap);
        items.forEach((t) => nextMap.set(t.ayat, t.teks));
        setTafsirMap(nextMap);
      } catch {
        showToast('Gagal memuat Tafsir Kemenag.');
      } finally {
        setLoadingTafsir(false);
      }
    },
    [openTafsirAyat, tafsirMap]
  );

  const handleBookmarkToggle = useCallback(
    (verse: AyatItem) => {
      const added = toggleBookmark({
        surahNumber: verse.surahNumber,
        surahName: surah?.namaLatin ?? `Surah ${verse.surahNumber}`,
        ayatNumber: verse.nomorAyat,
        arabicText: verse.teksArab,
        translationText: verse.teksIndonesia,
      });
      showToast(added ? `Ayat ${verse.nomorAyat} disimpan` : 'Penanda ayat dihapus');
    },
    [surah]
  );

  const handleMarkLastRead = useCallback(
    (verse: AyatItem) => {
      saveLastRead({
        surahNumber: verse.surahNumber,
        surahName: surah?.namaLatin ?? `Surah ${verse.surahNumber}`,
        surahArabic: surah?.nama ?? '',
        ayatNumber: verse.nomorAyat,
      });
      recordTilawahAyahRead(1);
      showToast(`Ditandai terakhir baca: Ayat ${verse.nomorAyat}`);
    },
    [surah]
  );

  const handleSwitchReciter = useCallback(
    (newId: ReciterId) => {
      saveQuranReaderPrefs({ ...prefs, reciterId: newId });
      if (followPlaying || followTiming) {
        void startFollowMode(activeFollowAyat ?? undefined, newId);
      } else if (hafalanPlaying && hafalanVerse) {
        void playHafalanVerse(hafalanVerse, newId);
      }
    },
    [prefs, followPlaying, followTiming, activeFollowAyat, startFollowMode, hafalanPlaying, hafalanVerse, playHafalanVerse]
  );

  // Dark / Light surface tokens (paired explicitly, zero split-brain contrast)
  const night = prefs.nightMode;
  const pageBg = night ? 'bg-slate-950' : effectiveViewMode === 'mushaf' ? 'bg-[#FBF8F1]' : 'bg-slate-50';
  const cardBg = night ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mushafPaperBg = night
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-[#FFFDF7] border-amber-200/70 text-slate-900';
  const mutedText = night ? 'text-slate-400' : 'text-slate-500';
  const bodyText = night ? 'text-slate-200' : 'text-slate-700';

  const headerTitle = isDirectPageMode
    ? `Halaman ${mushafPageNum} / 604`
    : surah?.namaLatin ?? `Surah ${surahNum}`;

  const followDurationSafe = followDurationMs > 0
    ? followDurationMs
    : followTiming?.timestamps[followTiming.timestamps.length - 1]?.timestamp_to ?? 0;

  return (
    <PageShell
      title={headerTitle}
      onBack={() => navigate('/alquran')}
      bgClass={pageBg}
      actions={
        <button
          type="button"
          onClick={() => {
            navigator.vibrate?.(8);
            setSettingsOpen(true);
          }}
          aria-label="Pengaturan Tampilan & Qari"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white active:scale-95"
        >
          <Settings size={19} strokeWidth={1.75} />
        </button>
      }
    >
      {/* Hidden audio elements */}
      <audio
        ref={followAudioRef}
        preload="none"
        onPlay={() => setFollowPlaying(true)}
        onPause={(e) => {
          if (!e.currentTarget.ended) {
            setFollowPlaying(false);
            syncActiveAudioProgressRef.current();
            flushVisitDurationNow();
          }
        }}
        onTimeUpdate={() => {
          handleFollowTimeUpdate();
          const now = Date.now();
          if (now - lastAudioSyncTickRef.current >= 4000) {
            lastAudioSyncTickRef.current = now;
            syncActiveAudioProgressRef.current();
          }
        }}
        onSeeking={handleFollowTimeUpdate}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setFollowDurationMs(d * 1000);
        }}
        onEnded={() => {
          syncActiveAudioProgressRef.current();
          flushVisitDurationNow();
          setFollowPlaying(false);
          setActiveFollowWordPos(null);
        }}
        onError={() => {
          setFollowPlaying(false);
          setFollowLoading(false);
          showToast('Gagal memutar audio murottal surah.');
        }}
      />

      <audio
        ref={hafalanAudioRef}
        preload="none"
        onPlay={() => setHafalanPlaying(true)}
        onPause={(e) => {
          if (!e.currentTarget.ended) {
            setHafalanPlaying(false);
            syncActiveAudioProgressRef.current();
            flushVisitDurationNow();
          }
        }}
        onTimeUpdate={() => {
          const now = Date.now();
          if (now - lastAudioSyncTickRef.current >= 4000) {
            lastAudioSyncTickRef.current = now;
            syncActiveAudioProgressRef.current();
          }
        }}
        onEnded={() => {
          syncActiveAudioProgressRef.current();
          flushVisitDurationNow();
          handleHafalanEnded();
        }}
        onError={() => {
          setHafalanPlaying(false);
          setHafalanLoading(false);
          showToast('Audio per ayat tidak tersedia untuk qari ini.');
        }}
      />

      <div className="px-4 pb-36 pt-3">
        {/* Top Control Strip: View Mode Switch + Murottal Follow CTA */}
        {!loading && !error && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {!isDirectPageMode ? (
              <div
                className={`inline-flex rounded-xl p-1 ${
                  night ? 'bg-slate-800' : 'bg-slate-200/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => saveQuranReaderPrefs({ ...prefs, viewMode: 'ayah' })}
                  className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    effectiveViewMode === 'ayah'
                      ? night
                        ? 'bg-slate-900 text-amber-300 shadow-sm'
                        : 'bg-white text-[#1E3A5F] shadow-sm'
                      : night
                        ? 'text-slate-400'
                        : 'text-slate-600'
                  }`}
                >
                  Mode Ayat
                </button>
                <button
                  type="button"
                  onClick={() => saveQuranReaderPrefs({ ...prefs, viewMode: 'mushaf' })}
                  className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    effectiveViewMode === 'mushaf'
                      ? night
                        ? 'bg-slate-900 text-amber-300 shadow-sm'
                        : 'bg-white text-[#1E3A5F] shadow-sm'
                      : night
                        ? 'text-slate-400'
                        : 'text-slate-600'
                  }`}
                >
                  Mushaf 15 Baris
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={mushafPageNum <= 1}
                  onClick={() => navigate(`/alquran/halaman/${Math.max(1, mushafPageNum - 1)}`)}
                  className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold disabled:opacity-40 ${cardBg}`}
                >
                  Hal. {Math.max(1, mushafPageNum - 1)}
                </button>
                <button
                  type="button"
                  disabled={mushafPageNum >= 604}
                  onClick={() => navigate(`/alquran/halaman/${Math.min(604, mushafPageNum + 1)}`)}
                  className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold disabled:opacity-40 ${cardBg}`}
                >
                  Hal. {Math.min(604, mushafPageNum + 1)}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {!isDirectPageMode && surah && (
                <button
                  type="button"
                  onClick={() => setJumpOpen(true)}
                  className={`flex min-h-[40px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold ${cardBg}`}
                >
                  <Compass size={15} strokeWidth={1.75} />
                  Ayat
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(8);
                  if (followPlaying) {
                    toggleFollowPlayPause();
                  } else {
                    void startFollowMode();
                  }
                }}
                disabled={followLoading}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-slate-900 active:scale-95 disabled:opacity-60"
                style={{ backgroundColor: GOLD }}
              >
                {followLoading ? (
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                ) : followPlaying ? (
                  <PauseCircle size={16} strokeWidth={1.75} />
                ) : (
                  <PlayCircle size={16} strokeWidth={1.75} />
                )}
                <span>{followPlaying ? 'Jeda' : 'Follow Murottal'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Loading / Error State */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className={`animate-pulse rounded-2xl border p-4 ${cardBg}`}
              >
                <div className="flex justify-between">
                  <div className={`h-7 w-7 rounded-lg ${night ? 'bg-slate-800' : 'bg-slate-200'}`} />
                  <div className={`h-7 w-24 rounded-lg ${night ? 'bg-slate-800' : 'bg-slate-200'}`} />
                </div>
                <div className={`mt-4 ml-auto h-7 w-4/5 rounded ${night ? 'bg-slate-800' : 'bg-slate-200'}`} />
                <div className={`mt-3 h-3 w-full rounded ${night ? 'bg-slate-800' : 'bg-slate-100'}`} />
                <div className={`mt-2 h-3 w-3/4 rounded ${night ? 'bg-slate-800' : 'bg-slate-100'}`} />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className={`rounded-2xl border p-6 text-center ${cardBg}`}>
            <WifiOff size={28} strokeWidth={1.75} className="mx-auto text-red-500" />
            <p className="mt-2 text-sm font-bold">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
              style={{ backgroundColor: NAVY }}
            >
              <RefreshCw size={15} strokeWidth={1.75} />
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* Surah Header Banner */}
            {!isDirectPageMode && surah && (
              <div
                className="mb-4 overflow-hidden rounded-2xl p-4 text-center text-white shadow-sm"
                style={{
                  background: `linear-gradient(145deg, #10253F 0%, ${NAVY} 62%, #194A4E 100%)`,
                }}
              >
                <p
                  dir="rtl"
                  className="text-2xl font-bold text-amber-200"
                  style={{ fontFamily: FONT_CSS_MAP.uthmani }}
                >
                  {surah.nama}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-balance">{surah.namaLatin}</h2>
                <p className="mt-0.5 text-xs text-white/80">
                  {surah.arti} · {surah.tempatTurun} · {surah.jumlahAyat} ayat · Hal.{' '}
                  {surah.pages[0]}–{surah.pages[1]}
                </p>

                {surah.bismillahPre && (
                  <p
                    dir="rtl"
                    className="mt-3 border-t border-white/15 pt-3 text-xl text-white"
                    style={{ fontFamily: FONT_CSS_MAP.uthmani }}
                  >
                    بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                  </p>
                )}
              </div>
            )}

            {/* VIEW MODE A: PER-AYAH READER WITH WORD-BY-WORD RASM UTSMANI HIGHLIGHT */}
            {effectiveViewMode === 'ayah' && (
              <div className="space-y-3">
                {activeVerses.map((verse) => {
                  const isFollowAyat = activeFollowAyat === verse.nomorAyat && followTiming?.surah_id === verse.surahNumber;
                  const isHafalanAyat = hafalanVerse?.verseKey === verse.verseKey;
                  const isAyatHighlighted = isFollowAyat || isHafalanAyat;
                  const isBookmarked = bookmarkSet.has(verse.verseKey);
                  const isLastRead =
                    lastRead?.surahNumber === verse.surahNumber &&
                    lastRead?.ayatNumber === verse.nomorAyat;
                  const isTafsirOpen = openTafsirAyat === verse.nomorAyat;
                  const tafsirText = tafsirMap.get(verse.nomorAyat);
                  const everyAyahUrl = buildEveryAyahUrl(
                    activeReciter,
                    verse.surahNumber,
                    verse.nomorAyat
                  );

                  return (
                    <article
                      key={verse.verseKey}
                      ref={(el) => {
                        ayatRefs.current[verse.verseKey] = el;
                      }}
                      className={`rounded-2xl border p-4 transition-colors duration-200 ${
                        isAyatHighlighted
                          ? night
                            ? 'border-amber-400/70 bg-amber-950/35'
                            : 'border-amber-400 bg-amber-50/75'
                          : cardBg
                      }`}
                    >
                      {/* Ayah Action Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 font-bold tabular-nums ${
                              isAyatHighlighted
                                ? 'bg-amber-400 text-slate-950'
                                : night
                                  ? 'bg-slate-800 text-amber-300'
                                  : 'bg-slate-100 text-[#1E3A5F]'
                            }`}
                          >
                            {verse.nomorAyat}
                          </span>
                          <span className={mutedText}>
                            Hal. {verse.pageNumber} · Juz {verse.juzNumber}
                          </span>
                          {isLastRead && (
                            <span
                              className={`font-semibold ${
                                night ? 'text-emerald-400' : 'text-emerald-600'
                              }`}
                            >
                              · Terakhir baca
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5">
                          {/* Play / Seek in Follow Mode OR Hafalan Repeat */}
                          <button
                            type="button"
                            onClick={() => {
                              navigator.vibrate?.(6);
                              if (isHafalanAyat && hafalanPlaying) {
                                stopHafalanAudio();
                              } else {
                                void playHafalanVerse(verse);
                              }
                            }}
                            aria-label={`Putar & Ulangi Ayat ${verse.nomorAyat}`}
                            title={`Putar / Hafalan Ayat ${verse.nomorAyat}`}
                            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                              isHafalanAyat && hafalanPlaying
                                ? night
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-amber-400/20 text-amber-700'
                                : mutedText
                            }`}
                          >
                            {isHafalanAyat && hafalanLoading ? (
                              <Loader2 size={17} strokeWidth={1.75} className="animate-spin" />
                            ) : isHafalanAyat && hafalanPlaying ? (
                              <Square size={16} strokeWidth={1.75} />
                            ) : (
                              <Repeat2 size={17} strokeWidth={1.75} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.vibrate?.(6);
                              void startFollowMode(verse.nomorAyat);
                            }}
                            aria-label={`Mulai Murottal Follow dari Ayat ${verse.nomorAyat}`}
                            title="Mulai Follow Mode dari ayat ini"
                            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                              isFollowAyat && followPlaying
                                ? night
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-amber-400/20 text-amber-700'
                                : mutedText
                            }`}
                          >
                            {isFollowAyat && followPlaying ? (
                              <Volume2 size={17} strokeWidth={1.75} />
                            ) : (
                              <Play size={17} strokeWidth={1.75} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.vibrate?.(6);
                              handleMarkLastRead(verse);
                            }}
                            aria-label="Tandai terakhir baca"
                            title="Tandai terakhir baca"
                            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                              isLastRead
                                ? night
                                  ? 'text-emerald-400'
                                  : 'text-emerald-600'
                                : mutedText
                            }`}
                          >
                            <MapPin size={16} strokeWidth={1.75} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.vibrate?.(6);
                              handleBookmarkToggle(verse);
                            }}
                            aria-label="Simpan ayat"
                            title="Simpan ayat"
                            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                              isBookmarked ? 'text-amber-500' : mutedText
                            }`}
                          >
                            <Bookmark
                              size={16}
                              strokeWidth={1.75}
                              fill={isBookmarked ? 'currentColor' : 'none'}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Verified Rasm Utsmani Word-by-Word Arabic Script */}
                      <div
                        dir="rtl"
                        className="mt-3 text-right leading-[2.25]"
                        style={{
                          fontFamily: FONT_CSS_MAP[prefs.fontFamily],
                          fontSize: `${prefs.fontSize}px`,
                        }}
                      >
                        {verse.words.map((w) => {
                          const isEndMarker = w.char_type_name === 'end';
                          const isWordActive =
                            isFollowAyat &&
                            followTiming?.has_word_segments &&
                            activeFollowWordPos === w.position &&
                            !isEndMarker;

                          return (
                            <span
                              key={`${verse.verseKey}-${w.id}-${w.position}`}
                              className={`inline rounded-md px-0.5 transition-colors duration-100 ${
                                isEndMarker
                                  ? night
                                    ? 'text-amber-300/90'
                                    : 'text-[#1E3A5F]/85'
                                  : isWordActive
                                    ? night
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-amber-300 text-slate-950'
                                    : ''
                              }`}
                            >
                              {isEndMarker ? ` ﴿${w.text_uthmani}﴾ ` : `${w.text_uthmani} `}
                            </span>
                          );
                        })}
                      </div>

                      {/* Latin Transliteration (EQuran.id v2) */}
                      {prefs.showLatin && verse.teksLatin && (
                        <p
                          className={`mt-2.5 text-[13px] font-medium italic leading-relaxed ${
                            night ? 'text-amber-300/90' : 'text-[#1E3A5F]'
                          }`}
                        >
                          {verse.teksLatin}
                        </p>
                      )}

                      {/* Terjemahan Indonesia Kemenag (Quran.com v4 resource 33) */}
                      {prefs.showTranslation && verse.teksIndonesia && (
                        <p className={`mt-2 text-sm leading-relaxed ${bodyText}`}>
                          {verse.teksIndonesia}
                        </p>
                      )}

                      {/* Ayah Footer: Tafsir Kemenag & Per-Ayah MP3 Download */}
                      <div
                        className={`mt-3 flex items-center justify-between border-t pt-2.5 text-xs ${
                          night ? 'border-slate-800' : 'border-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleTafsir(verse)}
                          className={`flex min-h-[40px] items-center gap-1.5 font-semibold ${
                            night ? 'text-amber-300' : 'text-[#1E3A5F]'
                          }`}
                        >
                          {isTafsirOpen ? (
                            <ChevronUp size={15} strokeWidth={1.75} />
                          ) : (
                            <BookOpen size={15} strokeWidth={1.75} />
                          )}
                          <span>{isTafsirOpen ? 'Tutup Tafsir' : 'Tafsir Kemenag'}</span>
                        </button>

                        {activeReciter.allow_download && (
                          <a
                            href={everyAyahUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={`QS-${verse.surahNumber}-Ayat-${verse.nomorAyat}.mp3`}
                            className={`flex min-h-[40px] items-center gap-1 font-medium ${mutedText} hover:underline`}
                          >
                            <Download size={14} strokeWidth={1.75} />
                            <span>Audio Ayat</span>
                          </a>
                        )}
                      </div>

                      {/* Expandable Tafsir Kemenag */}
                      {isTafsirOpen && (
                        <div
                          className={`mt-2 rounded-xl border p-3.5 text-xs leading-relaxed ${
                            night
                              ? 'border-slate-800 bg-slate-950/60 text-slate-300'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <p
                            className={`mb-1.5 font-bold ${
                              night ? 'text-amber-300' : 'text-[#1E3A5F]'
                            }`}
                          >
                            Tafsir Kemenag · Ayat {verse.nomorAyat}
                          </p>
                          {loadingTafsir && !tafsirText ? (
                            <p className={mutedText}>Memuat Tafsir Kemenag…</p>
                          ) : tafsirText ? (
                            <p className="whitespace-pre-line">{tafsirText}</p>
                          ) : (
                            <p className={mutedText}>Tafsir untuk ayat ini belum tersedia.</p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* VIEW MODE B: MUSHAF MADINAH 15 BARIS (604 HALAMAN) */}
            {effectiveViewMode === 'mushaf' && (
              <div className="space-y-4">
                {mushafPages.map((pg) => (
                  <section
                    key={pg.pageNumber}
                    className={`rounded-2xl border px-3.5 py-4 shadow-sm ${mushafPaperBg}`}
                  >
                    <div
                      className={`mb-3 flex items-center justify-between border-b pb-2 text-xs font-semibold ${
                        night ? 'border-slate-800 text-slate-400' : 'border-amber-200/70 text-slate-500'
                      }`}
                    >
                      <span>Halaman {pg.pageNumber} / 604</span>
                      <span>Juz {pg.juzNumber}</span>
                    </div>

                    <div className="space-y-1.5" dir="rtl">
                      {pg.lines.map((line) => (
                        <div
                          key={`${pg.pageNumber}-${line.lineNumber}`}
                          className="flex flex-wrap items-baseline justify-between gap-x-1 leading-[2.15]"
                          style={{
                            fontFamily: FONT_CSS_MAP[prefs.fontFamily],
                            fontSize: `${Math.max(20, prefs.fontSize - 3)}px`,
                          }}
                        >
                          {line.items.map(({ verse, word }) => {
                            const isEndMarker = word.char_type_name === 'end';
                            const isFollowAyat =
                              activeFollowAyat === verse.nomorAyat &&
                              followTiming?.surah_id === verse.surahNumber;
                            const isWordActive =
                              isFollowAyat &&
                              followTiming?.has_word_segments &&
                              activeFollowWordPos === word.position &&
                              !isEndMarker;
                            const isSelectedVerse = inspectedVerse?.verseKey === verse.verseKey;

                            return (
                              <button
                                key={`${verse.verseKey}-${word.id}-${word.position}`}
                                type="button"
                                ref={(el) => {
                                  if (word.position === 1) {
                                    ayatRefs.current[verse.verseKey] = el;
                                  }
                                }}
                                onClick={() => setInspectedVerse(verse)}
                                className={`inline rounded px-0.5 text-right transition-colors duration-100 ${
                                  isEndMarker
                                    ? night
                                      ? 'text-amber-300'
                                      : 'text-[#1E3A5F]'
                                    : isWordActive
                                      ? 'bg-amber-400 text-slate-950'
                                      : isFollowAyat || isSelectedVerse
                                        ? night
                                          ? 'bg-amber-400/20 text-amber-100'
                                          : 'bg-amber-100 text-slate-950'
                                        : ''
                                }`}
                              >
                                {isEndMarker ? `﴿${word.text_uthmani}﴾` : word.text_uthmani}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* Next / Prev Navigation Footer */}
            {!isDirectPageMode && surah && (
              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={surah.nomor <= 1}
                  onClick={() => navigate(`/alquran/${Math.max(1, surah.nomor - 1)}`)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold disabled:opacity-40 ${cardBg}`}
                >
                  <ChevronLeft size={16} strokeWidth={1.75} />
                  Surah Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={surah.nomor >= 114}
                  onClick={() => navigate(`/alquran/${Math.min(114, surah.nomor + 1)}`)}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white disabled:opacity-40"
                  style={{ backgroundColor: NAVY }}
                >
                  Surah Berikutnya
                  <ChevronRight size={16} strokeWidth={1.75} />
                </button>
              </div>
            )}

            {isDirectPageMode && (
              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={mushafPageNum <= 1}
                  onClick={() => navigate(`/alquran/halaman/${Math.max(1, mushafPageNum - 1)}`)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold disabled:opacity-40 ${cardBg}`}
                >
                  <ChevronLeft size={16} strokeWidth={1.75} />
                  Hal. {Math.max(1, mushafPageNum - 1)}
                </button>
                <button
                  type="button"
                  disabled={mushafPageNum >= 604}
                  onClick={() => navigate(`/alquran/halaman/${Math.min(604, mushafPageNum + 1)}`)}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white disabled:opacity-40"
                  style={{ backgroundColor: NAVY }}
                >
                  Hal. {Math.min(604, mushafPageNum + 1)}
                  <ChevronRight size={16} strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div ref={surahEndSentinelRef} className="h-2 w-full" aria-hidden="true" />
          </>
        )}
      </div>

      {/* Verse Detail Sheet when tapping any word in Mushaf 15-Baris mode */}
      {inspectedVerse && effectiveViewMode === 'mushaf' && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] p-3"
          style={{ paddingBottom: followTiming || hafalanVerse ? '96px' : '16px' }}
        >
          <div className={`rounded-2xl border p-4 shadow-xl ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-xs font-bold ${night ? 'text-amber-300' : 'text-[#1E3A5F]'}`}>
                QS. {inspectedVerse.surahNumber} · Ayat {inspectedVerse.nomorAyat} · Hal.{' '}
                {inspectedVerse.pageNumber}
              </p>
              <button
                type="button"
                onClick={() => setInspectedVerse(null)}
                aria-label="Tutup pratinjau ayat"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>
            {inspectedVerse.teksLatin && (
              <p className={`mt-1.5 text-xs italic ${night ? 'text-amber-200' : 'text-[#1E3A5F]'}`}>
                {inspectedVerse.teksLatin}
              </p>
            )}
            <p className={`mt-1.5 text-xs leading-relaxed ${bodyText}`}>
              {inspectedVerse.teksIndonesia}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void playHafalanVerse(inspectedVerse)}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-xs font-bold text-slate-950"
              >
                <Repeat2 size={15} strokeWidth={1.75} />
                Ulangi Ayat
              </button>
              <button
                type="button"
                onClick={() => void startFollowMode(inspectedVerse.nomorAyat)}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: NAVY }}
              >
                <Play size={15} strokeWidth={1.75} />
                Follow dari Sini
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STICKY BOTTOM AUDIO BAR: FOLLOW MODE OR HAFALAN REPEAT */}
      {(followTiming || followLoading || hafalanVerse) && (
        <div
          className={`fixed bottom-0 left-0 right-0 z-40 mx-auto max-w-[430px] border-t px-4 py-2.5 backdrop-blur-md ${
            night
              ? 'border-slate-800 bg-slate-900/95 text-slate-100'
              : 'border-slate-200 bg-white/95 text-slate-900'
          }`}
        >
          {hafalanVerse ? (
            /* Hafalan / Ulangi Ayat Controls (EveryAyah) */
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const el = hafalanAudioRef.current;
                    if (!el) return;
                    if (el.paused) {
                      void el.play().then(() => setHafalanPlaying(true));
                    } else {
                      el.pause();
                      setHafalanPlaying(false);
                    }
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-950"
                  style={{ backgroundColor: GOLD }}
                  aria-label={hafalanPlaying ? 'Jeda hafalan' : 'Putar hafalan'}
                >
                  {hafalanLoading ? (
                    <Loader2 size={19} strokeWidth={1.75} className="animate-spin" />
                  ) : hafalanPlaying ? (
                    <Pause size={19} strokeWidth={1.75} />
                  ) : (
                    <Play size={19} strokeWidth={1.75} />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">
                    Hafalan QS. {hafalanVerse.surahNumber}:{hafalanVerse.nomorAyat} ·{' '}
                    {hafalanRepeatTarget === 0
                      ? `Ulangi ${hafalanCurrentLoop} (Loop)`
                      : `Ulangi ${hafalanCurrentLoop}/${hafalanRepeatTarget}`}
                  </p>
                  <p className={`truncate text-[11px] ${mutedText}`}>
                    {activeReciter.reciter_name} · EveryAyah
                  </p>
                </div>

                <button
                  type="button"
                  onClick={stopHafalanAudio}
                  aria-label="Tutup pemutar hafalan"
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${mutedText}`}
                >
                  <X size={20} strokeWidth={1.75} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  {REPEAT_PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setHafalanRepeatTarget(p.value)}
                      className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold ${
                        hafalanRepeatTarget === p.value
                          ? 'bg-[#1E3A5F] text-white'
                          : night
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHafalanAutoAdvance((v) => !v)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold ${
                    hafalanAutoAdvance
                      ? 'bg-emerald-600 text-white'
                      : night
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Lanjut: {hafalanAutoAdvance ? 'Ya' : 'Off'}
                </button>
              </div>
            </div>
          ) : (
            /* Murottal Follow Mode Controls */
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleFollowPlayPause}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-950"
                  style={{ backgroundColor: GOLD }}
                  aria-label={followPlaying ? 'Jeda murottal' : 'Putar murottal'}
                >
                  {followLoading ? (
                    <Loader2 size={19} strokeWidth={1.75} className="animate-spin" />
                  ) : followPlaying ? (
                    <Pause size={19} strokeWidth={1.75} />
                  ) : (
                    <Play size={19} strokeWidth={1.75} />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="truncate">
                      {activeReciter.reciter_name}
                      {activeFollowAyat ? ` · Ayat ${activeFollowAyat}` : ''}
                    </span>
                    <span className={`ml-2 shrink-0 font-normal tabular-nums ${mutedText}`}>
                      {formatTimeMs(followProgressMs)} / {formatTimeMs(followDurationSafe)}
                    </span>
                  </div>
                  <p className={`truncate text-[11px] ${mutedText}`}>
                    {followTiming?.has_word_segments
                      ? 'Follow Mode aktif · Sorotan ayat & kata'
                      : 'Follow Mode · Highlight per ayat saja'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextIdx =
                      (SPEED_OPTIONS.indexOf(playbackSpeed) + 1) % SPEED_OPTIONS.length;
                    setPlaybackSpeed(SPEED_OPTIONS[nextIdx]);
                  }}
                  className={`min-h-[36px] rounded-lg px-2 text-[11px] font-bold tabular-nums ${
                    night ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {playbackSpeed}x
                </button>

                {activeReciter.allow_download && followTiming?.audio_url && (
                  <a
                    href={followTiming.audio_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={`Murottal-Surah-${followTiming.surah_id}-${activeReciter.slug}.mp3`}
                    aria-label="Unduh murottal surah"
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${mutedText}`}
                  >
                    <Download size={17} strokeWidth={1.75} />
                  </a>
                )}

                <button
                  type="button"
                  onClick={stopFollowAudio}
                  aria-label="Tutup murottal"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${mutedText}`}
                >
                  <X size={19} strokeWidth={1.75} />
                </button>
              </div>

              {/* Scrubber bar */}
              {followDurationSafe > 0 && (
                <input
                  type="range"
                  min={0}
                  max={followDurationSafe}
                  value={Math.min(followProgressMs, followDurationSafe)}
                  onChange={(e) => {
                    const targetMs = Number(e.target.value);
                    if (followAudioRef.current) {
                      followAudioRef.current.currentTime = targetMs / 1000;
                    }
                    setFollowProgressMs(targetMs);
                  }}
                  aria-label="Posisi audio murottal"
                  className="h-1.5 w-full cursor-pointer accent-[#1E3A5F]"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Jump to Ayah Sheet */}
      {jumpOpen && surah && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
          onClick={() => setJumpOpen(false)}
        >
          <div
            className={`sheet-panel max-h-[70vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl px-5 pb-7 pt-3 shadow-2xl ${
              night ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`mx-auto mb-3 h-1.5 w-10 rounded-full ${
                night ? 'bg-slate-700' : 'bg-slate-300'
              }`}
            />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Lompat ke Ayat ({surah.jumlahAyat})</h3>
              <button
                type="button"
                onClick={() => setJumpOpen(false)}
                aria-label="Tutup"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400"
              >
                <X size={21} strokeWidth={1.75} />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {surah.ayat.map((a) => (
                <button
                  key={a.verseKey}
                  type="button"
                  onClick={() => {
                    setJumpOpen(false);
                    const node = ayatRefs.current[a.verseKey];
                    if (node) {
                      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                  }}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold tabular-nums ${
                    night
                      ? 'border-slate-700 bg-slate-800 text-slate-100'
                      : 'border-slate-200 bg-slate-50 text-[#1E3A5F]'
                  }`}
                >
                  {a.nomorAyat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reader Settings & Qari Database Sheet */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className={`sheet-panel max-h-[82vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl px-5 pb-7 pt-3 shadow-2xl ${
              night ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`mx-auto mb-3 h-1.5 w-10 rounded-full ${
                night ? 'bg-slate-700' : 'bg-slate-300'
              }`}
            />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Pengaturan Bacaan &amp; Qari</h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Tutup"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400"
              >
                <X size={21} strokeWidth={1.75} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Arabic Font Size */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Ukuran Huruf Arab</span>
                  <span className="tabular-nums">{prefs.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={40}
                  step={1}
                  value={prefs.fontSize}
                  onChange={(e) =>
                    saveQuranReaderPrefs({ ...prefs, fontSize: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-[#1E3A5F]"
                />
              </div>

              {/* Font Choice */}
              <div>
                <p className="text-xs font-semibold">Jenis Huruf Rasm Utsmani</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'uthmani', label: 'Utsmani' },
                      { id: 'amiri', label: 'Amiri' },
                      { id: 'naskh', label: 'Naskh' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => saveQuranReaderPrefs({ ...prefs, fontFamily: f.id })}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                        prefs.fontFamily === f.id
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : night
                            ? 'border-slate-700 bg-slate-800 text-slate-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                <label
                  className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2 ${
                    night ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <span className="text-xs font-semibold">Transliterasi Latin</span>
                  <input
                    type="checkbox"
                    checked={prefs.showLatin}
                    onChange={(e) =>
                      saveQuranReaderPrefs({ ...prefs, showLatin: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#1E3A5F]"
                  />
                </label>

                <label
                  className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2 ${
                    night ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <span className="text-xs font-semibold">Terjemahan Kemenag</span>
                  <input
                    type="checkbox"
                    checked={prefs.showTranslation}
                    onChange={(e) =>
                      saveQuranReaderPrefs({ ...prefs, showTranslation: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#1E3A5F]"
                  />
                </label>

                <label
                  className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2 ${
                    night ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <span className="text-xs font-semibold">Auto-Scroll Follow Mode</span>
                  <input
                    type="checkbox"
                    checked={prefs.autoScrollFollow}
                    onChange={(e) =>
                      saveQuranReaderPrefs({ ...prefs, autoScrollFollow: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#1E3A5F]"
                  />
                </label>

                <label
                  className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2 ${
                    night ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <span className="text-xs font-semibold">Mode Malam (Gelap)</span>
                  <input
                    type="checkbox"
                    checked={prefs.nightMode}
                    onChange={(e) =>
                      saveQuranReaderPrefs({ ...prefs, nightMode: e.target.checked })
                    }
                    className="h-5 w-5 accent-[#1E3A5F]"
                  />
                </label>
              </div>

              {/* Database Qari (audio_recitations) */}
              <div>
                <p className="text-xs font-semibold">Pilih Qari (Audio Recitations)</p>
                <div className="mt-2 space-y-1.5">
                  {ACTIVE_RECITATIONS.map((q) => {
                    const selected = prefs.reciterId === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => handleSwitchReciter(q.id)}
                        className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-left transition-colors ${
                          selected
                            ? night
                              ? 'border-amber-400 bg-amber-400/15'
                              : 'border-[#1E3A5F] bg-[#1E3A5F]/10'
                            : night
                              ? 'border-slate-800 bg-slate-950/40'
                              : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold">{q.reciter_name}</p>
                          <p className={`text-[11px] ${mutedText}`}>
                            {q.style} · ID {q.id}
                          </p>
                        </div>
                        {selected && (
                          <Check
                            size={18}
                            strokeWidth={2}
                            className={night ? 'text-amber-300' : 'text-[#1E3A5F]'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
