import {
  ArrowLeft,
  ArrowRightCircle,
  ArrowUpDown,
  Award,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Headphones,
  Home,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  Smartphone,
  Trash2,
  Type,
  Video,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import pagiSceneImg from '../assets/images/dzikir_pagi_scene_1796382757887.jpg';
import petangSceneImg from '../assets/images/dzikir_petang_scene_1796382758146.jpg';
import { AnimatedCheckIcon } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import type { DzikirItem } from '../data/dzikirData';
import {
  ARABIC_FONTS,
  AUDIO_SPEEDS,
  DZIKIR_KEUTAMAAN,
  DZIKIR_THEMES,
  GOLD,
  NAVY,
  getAudioCountPerPlay,
  getAudioSegments,
  getAudioUrl,
} from '../data/dzikirMeta';
import {
  cacheAudioUrl,
  getAudioCurrentTime,
  getAudioState,
  getCachedAudioUrls,
  getQuranAyahUrl,
  getStoredVolume,
  pauseAudio,
  playCompletionFanfare,
  playQueue,
  resumeAudio,
  setAudioSpeed,
  setAudioVolume,
  setRepeatEndCallback,
  stopAudio,
  subscribeAudioState,
  subscribeAudioTick,
  uncacheAudioUrls,
  unlockWebAudio,
  type QueueTrack,
} from '../utils/audioPlayer';
import {
  MIN_DZIKIR_COMMUNITY_READ_MS,
  getDzikirActiveReadMs,
  getDzikirChallenge,
  getDzikirDailyLog,
  getDzikirProgressRatio,
  getDzikirStreak,
  saveDzikirDuration,
  showToast,
  syncTodayDzikirProgress,
} from '../utils/dzikirStorage';
import {
  getYouTubeId,
  refreshYouTubeManifest,
  reportDzikirCompletion,
  subscribeYouTubeManifest,
} from '../utils/misykatApi';
import { toDateKey } from '../utils/prayerAndHijri';
import { shareAchievement } from '../utils/shareCard';
import { useSheetDrag } from '../utils/sheetDrag';
import {
  flushVisitDurationNow,
  pulseActiveVisit,
  setAnalyticsMediaActive,
} from '../utils/visitorAnalytics';

const FONT_STORAGE_KEY = 'dzikir_font';
const FONT_SIZE_KEY = 'dzikir_font_size';
const LATIN_KEY = 'dzikir_show_latin';
const COUNTER_KEY = 'dzikir_show_counter';
const FULL_TRANS_KEY = 'dzikir_full_trans';
const VOLUME_KEYS_KEY = 'dzikir_volume_keys';
const AUDIO_MODE_KEY = 'dzikir_audio_mode';
const AUDIO_SPEED_KEY = 'dzikir_audio_speed';
const PACE_MEDIAN_KEY = 'dzikir_pace_sec';
const TRANSLATION_TRUNCATE_LEN = 220;

const TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatTimerClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getAllCacheableAudioUrls(items: DzikirItem[]): string[] {
  const urls: string[] = [];
  for (const item of items) {
    const localUrl = getAudioUrl(item.id);
    if (localUrl) {
      urls.push(localUrl);
      continue;
    }
    if (item.quranRef) {
      const { surah, ayahFrom, ayahTo } = item.quranRef;
      if (ayahFrom === 1 && surah !== 1 && surah !== 9) {
        urls.push(getQuranAyahUrl(1, 1));
      }
      for (let a = ayahFrom; a <= ayahTo; a++) {
        urls.push(getQuranAyahUrl(surah, a));
      }
    }
  }
  return [...new Set(urls)];
}

function ToggleSwitch({ on }: { on: boolean }) {
  return (
    <span
      className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ backgroundColor: on ? GOLD : '#d1d5db' }}
    >
      <span
        className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
        style={{ transform: on ? 'translateX(20px)' : 'translateX(0)' }}
      />
    </span>
  );
}

export function DzikirReaderPage({
  title,
  items,
}: {
  title: 'Dzikir Pagi' | 'Dzikir Petang';
  items: DzikirItem[];
}) {
  const navigate = useNavigate();
  const isPagi = title === 'Dzikir Pagi';
  const kind = isPagi ? 'pagi' : 'petang';
  const theme = DZIKIR_THEMES[kind];

  const lastIndexKey = `${title}_last_index`;
  const progressKey = (idx: number) => `${title}_progress_${idx}`;
  const timerKey = `${title}_timer`;

  const [index, setIndex] = useState(() =>
    Math.min(Number(localStorage.getItem(lastIndexKey) ?? 0), items.length - 1)
  );
  const [counts, setCounts] = useState<number[]>(() =>
    items.map((_, idx) => Number(localStorage.getItem(progressKey(idx)) ?? 0))
  );
  const [showCounter, setShowCounter] = useState(() => localStorage.getItem(COUNTER_KEY) !== 'false');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'display' | 'audio'>('display');
  const settingsSheet = useSheetDrag(showSettings, () => setShowSettings(false));

  const [showMenu, setShowMenu] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [pocketMode, setPocketMode] = useState(false);
  const [fontId, setFontId] = useState(() => localStorage.getItem(FONT_STORAGE_KEY) ?? 'naskh');
  const [fontSize, setFontSize] = useState(() => Number(localStorage.getItem(FONT_SIZE_KEY) ?? 26));
  const [showLatin, setShowLatin] = useState(() => localStorage.getItem(LATIN_KEY) !== 'false');
  const [fullTrans, setFullTrans] = useState(() => localStorage.getItem(FULL_TRANS_KEY) === '1');
  const [reviewAfterComplete, setReviewAfterComplete] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const pillStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    pillStripRef.current
      ?.querySelector('[data-cur="true"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [index]);

  const toggleLatin = () =>
    setShowLatin((v) => {
      localStorage.setItem(LATIN_KEY, String(!v));
      return !v;
    });

  const toggleFullTrans = () =>
    setFullTrans((v) => {
      localStorage.setItem(FULL_TRANS_KEY, v ? '0' : '1');
      return !v;
    });

  const toggleCounter = () =>
    setShowCounter((v) => {
      const next = !v;
      localStorage.setItem(COUNTER_KEY, String(next));
      return next;
    });

  const [audioMode, setAudioMode] = useState<'follow' | 'listen'>(() =>
    localStorage.getItem(AUDIO_MODE_KEY) === 'listen' ? 'listen' : 'follow'
  );
  const [audioSpeed, setAudioSpeedState] = useState(() => {
    const saved = Number(localStorage.getItem(AUDIO_SPEED_KEY));
    return AUDIO_SPEEDS.includes(saved) ? saved : 1;
  });
  const [audioVolume, setAudioVolumeState] = useState(getStoredVolume);
  const [showVolumePopover, setShowVolumePopover] = useState(false);
  const [cachedCount, setCachedCount] = useState(0);
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [downloadingAll, setDownloadingAll] = useState(false);
  const volumePopoverRef = useRef<HTMLDivElement | null>(null);
  const cachingSetRef = useRef(new Set<string>());

  useEffect(() => {
    if (!showVolumePopover) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!volumePopoverRef.current?.contains(e.target as Node)) {
        setShowVolumePopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowVolumePopover(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showVolumePopover]);

  const audioState = useSyncExternalStore(subscribeAudioState, getAudioState);
  const readerPlayingRef = useRef(false);
  const isAudioPlayingRef = useRef(false);
  const countsRef = useRef<number[]>(counts);
  const audioModeRef = useRef(audioMode);
  audioModeRef.current = audioMode;

  const [, setManifestTick] = useState(0);
  useEffect(() => {
    refreshYouTubeManifest();
    return subscribeYouTubeManifest(() => setManifestTick((t) => t + 1));
  }, []);

  useEffect(() => {
    let alive = true;
    const urls = getAllCacheableAudioUrls(items);
    getCachedAudioUrls().then((cached) => {
      if (alive) setCachedCount(urls.filter((u) => cached.has(u)).length);
    });
    return () => {
      alive = false;
    };
  }, [items]);

  // Keep screen awake during Focus / Pocket mode when browser supports WakeLock
  useEffect(() => {
    if (!focusMode && !pocketMode) return;
    let sentinel: WakeLockSentinel | undefined;
    navigator.wakeLock
      ?.request('screen')
      .then((s) => {
        sentinel = s;
      })
      .catch(() => undefined);
    return () => {
      sentinel?.release().catch(() => undefined);
    };
  }, [focusMode, pocketMode]);

  const currentItem = items[index];
  const allAudioUrls = getAllCacheableAudioUrls(items);
  const currentCount = counts[index] ?? 0;
  const isCurrentDone = currentCount >= currentItem.repeat;
  const isAllDone = items.every((item, idx) => (counts[idx] ?? 0) >= item.repeat);
  const firstPendingIdx = items.findIndex((item, idx) => (counts[idx] ?? 0) < item.repeat);
  const totalRemainingItems = items.filter(
    (item, idx) => (counts[idx] ?? 0) < item.repeat
  ).length;
  const priorPendingIdxs = items
    .map((_, idx) => idx)
    .filter((idx) => idx < index && (counts[idx] ?? 0) < items[idx].repeat);
  const hasPriorPending = priorPendingIdxs.length > 0 && !isCurrentDone;

  const fontCss = ARABIC_FONTS.find((f) => f.id === fontId)?.css ?? ARABIC_FONTS[0].css;

  // Session Net & Gross Timer
  const [timerState, setTimerState] = useState<{
    startAt: number;
    netMs: number;
    endAt?: number;
  }>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(timerKey) ?? 'null');
      if (parsed && typeof parsed.startAt === 'number') return parsed;
    } catch {
      // ignore
    }
    return { startAt: Date.now(), netMs: 0 };
  });
  const [, setTickClock] = useState(0);

  useEffect(() => {
    localStorage.setItem(timerKey, JSON.stringify(timerState));
  }, [timerState, timerKey]);

  useEffect(() => {
    if (timerState.endAt) return;
    let last = Date.now();
    const tickDelta = () => {
      const now = Date.now();
      const rawDelta = Math.max(0, now - last);
      const delta = isAudioPlayingRef.current
        ? Math.min(rawDelta, 3_600_000)
        : Math.min(rawDelta, 5000);
      last = now;
      if (delta > 0 && (document.visibilityState === 'visible' || isAudioPlayingRef.current)) {
        setTimerState((prev) => (prev.endAt ? prev : { ...prev, netMs: prev.netMs + delta }));
      }
      setTickClock(now);
    };
    const onRecover = () => {
      if (document.visibilityState === 'visible' || isAudioPlayingRef.current) {
        tickDelta();
      }
    };
    const interval = window.setInterval(tickDelta, 1000);
    let lastAudioTickAt = 0;
    const unsubAudioTick = subscribeAudioTick(() => {
      const now = Date.now();
      if (now - lastAudioTickAt >= 1000) {
        lastAudioTickAt = now;
        tickDelta();
      }
    });
    document.addEventListener('visibilitychange', onRecover);
    window.addEventListener('focus', onRecover);
    window.addEventListener('pageshow', onRecover);
    return () => {
      window.clearInterval(interval);
      unsubAudioTick();
      document.removeEventListener('visibilitychange', onRecover);
      window.removeEventListener('focus', onRecover);
      window.removeEventListener('pageshow', onRecover);
    };
  }, [timerState.endAt]);

  useEffect(() => {
    if (!isAllDone || timerState.endAt) return;
    const endAt = Date.now();
    if (timerState.netMs >= 10000) {
      saveDzikirDuration(kind, {
        net: timerState.netMs,
        gross: endAt - timerState.startAt,
      });
    }
    setTimerState((prev) => ({ ...prev, endAt }));
    const todayKey = toDateKey(new Date());
    if (getDzikirActiveReadMs(kind, todayKey) >= MIN_DZIKIR_COMMUNITY_READ_MS) {
      void reportDzikirCompletion(kind, todayKey);
    }
    flushVisitDurationNow();
  }, [isAllDone, timerState, kind]);

  // Keep reading/audio duration synced with analytics & require >= 2 minutes active reading for community participation
  const latestCompletionContextRef = useRef({
    index,
    isAllDone,
    showCounter,
    audioMode,
    itemCount: items.length,
  });
  latestCompletionContextRef.current = {
    index,
    isAllDone,
    showCounter,
    audioMode,
    itemCount: items.length,
  };

  useEffect(() => {
    const MIN_READ_MS = MIN_DZIKIR_COMMUNITY_READ_MS;
    const todayKey = toDateKey(new Date());
    const storageKey = `dzikir_active_read_ms:${kind}:${todayKey}`;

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
      void reportDzikirCompletion(kind, todayKey);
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

    const checkAndReport = (isExiting = false) => {
      resumeIfActive();
      const liveMs = visibleSince !== null ? Date.now() - visibleSince : 0;
      const totalMs = accumulatedMs + liveMs;
      writeStoredMs(totalMs);

      if (isAudioPlayingRef.current) {
        pulseActiveVisit(0);
      }

      const ctx = latestCompletionContextRef.current;
      const atLastItem = ctx.index >= ctx.itemCount - 1;
      const counterlessDone = !ctx.showCounter || ctx.audioMode === 'listen';

      if (
        !reported &&
        totalMs >= MIN_READ_MS &&
        (ctx.isAllDone || atLastItem || counterlessDone || isExiting)
      ) {
        triggerCompleted();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' || isAudioPlayingRef.current) {
        if (visibleSince === null) visibleSince = Date.now();
      } else if (visibleSince !== null) {
        accumulatedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      checkAndReport(false);
    };

    const handleInteraction = () => {
      const now = Date.now();
      if (now - lastInteractionAtMs < 2000) return;
      lastInteractionAtMs = now;
      resumeIfActive();
    };

    checkAndReport(false);
    const intervalId = window.setInterval(() => checkAndReport(false), 5000);
    let lastAudioSyncMs = 0;
    const unsubAudioTick = subscribeAudioTick(() => {
      const now = Date.now();
      if (now - lastAudioSyncMs >= 4000) {
        lastAudioSyncMs = now;
        checkAndReport(false);
      }
    });
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleInteraction);
    window.addEventListener('pageshow', handleInteraction);
    window.addEventListener('scroll', handleInteraction, { passive: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true });
    window.addEventListener('touchstart', handleInteraction, { passive: true });

    return () => {
      window.clearInterval(intervalId);
      unsubAudioTick();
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
      checkAndReport(true);
      flushVisitDurationNow();
    };
  }, [kind]);

  const netLabel = formatTimerClock(timerState.netMs);
  const grossLabel = formatTimerClock((timerState.endAt ?? Date.now()) - timerState.startAt);

  // Exit guard
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const hasIncomplete = !isAllDone;

  const handleBack = () => {
    if (hasIncomplete) setShowExitConfirm(true);
    else navigate(-1);
  };

  useEffect(() => {
    if (!hasIncomplete) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasIncomplete]);

  useEffect(() => {
    localStorage.setItem(lastIndexKey, String(index));
  }, [index, lastIndexKey]);

  const setItemCount = (idx: number, value: number) => {
    setCounts((prev) => {
      const next = [...prev];
      next[idx] = value;
      localStorage.setItem(progressKey(idx), String(value));
      return next;
    });
  };

  countsRef.current = counts;

  // Pace calculation (median seconds per tap)
  const lastTapMsRef = useRef(0);
  const [medianPaceSec, setMedianPaceSec] = useState(
    () => Number(localStorage.getItem(PACE_MEDIAN_KEY)) || 0
  );
  const recentIntervalsRef = useRef<number[]>([]);

  const recordTapPace = () => {
    const now = Date.now();
    const diffSec = (now - lastTapMsRef.current) / 1000;
    lastTapMsRef.current = now;
    if (diffSec < 0.4 || diffSec > 30) return;
    recentIntervalsRef.current = [...recentIntervalsRef.current.slice(-19), diffSec];
    if (recentIntervalsRef.current.length < 5) return;
    const sorted = [...recentIntervalsRef.current].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    setMedianPaceSec(med);
    localStorage.setItem(PACE_MEDIAN_KEY, med.toFixed(2));
  };

  // Auto-advance timer after completing an item
  const [autoAdvanceItem, setAutoAdvanceItem] = useState<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | undefined>(undefined);

  const clearAutoAdvance = () => {
    window.clearTimeout(autoAdvanceTimerRef.current);
    setAutoAdvanceItem(null);
  };

  const scheduleAutoAdvance = (completedIdx: number) => {
    if (completedIdx >= items.length - 1) return;
    window.clearTimeout(autoAdvanceTimerRef.current);
    setAutoAdvanceItem(completedIdx);
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      setAutoAdvanceItem(null);
      setIndex((cur) => (cur === completedIdx ? completedIdx + 1 : cur));
    }, 1400);
  };

  useEffect(() => {
    if (autoAdvanceItem !== null && autoAdvanceItem !== index) {
      clearAutoAdvance();
    }
  }, [index, autoAdvanceItem]);

  useEffect(() => () => window.clearTimeout(autoAdvanceTimerRef.current), []);

  // Increment & Decrement
  const incrementItem = (idx: number, delta = 1) => {
    const cur = countsRef.current[idx] ?? 0;
    const targetItem = items[idx];
    if (cur >= targetItem.repeat) return;
    const nextVal = Math.min(targetItem.repeat, cur + delta);
    countsRef.current = countsRef.current.map((v, i) => (i === idx ? nextVal : v));
    setItemCount(idx, nextVal);
    if (delta === 1) recordTapPace();

    if (nextVal >= targetItem.repeat) {
      const completedAll = items.every(
        (it, i) => (i === idx ? nextVal : countsRef.current[i] ?? 0) >= it.repeat
      );
      navigator.vibrate?.(completedAll ? [100, 80, 100, 80, 250] : [70, 60, 90]);
      if (completedAll) playCompletionFanfare();
      scheduleAutoAdvance(idx);
    } else if (delta > 1) {
      navigator.vibrate?.([20, 40, 20]);
    } else if (targetItem.repeat > 12 && nextVal % 10 === 0) {
      navigator.vibrate?.([35, 55, 35]);
    } else {
      navigator.vibrate?.(10);
    }
  };

  const [floatingDelta, setFloatingDelta] = useState<{ text: string; key: number } | null>(null);
  const decrementItem = (idx: number) => {
    const cur = countsRef.current[idx] ?? 0;
    if (cur <= 0) return;
    countsRef.current = countsRef.current.map((v, i) => (i === idx ? cur - 1 : v));
    setItemCount(idx, cur - 1);
    navigator.vibrate?.([15, 30, 15]);
    setFloatingDelta({ text: '−1', key: Date.now() });
  };

  // Sync storage whenever counts change
  useEffect(() => {
    const { challengeDay } = syncTodayDzikirProgress();
    if (challengeDay) {
      showToast('Alhamdulillah', `Hari ke-${challengeDay} tantangan tercatat selesai!`, 2500);
    }
  }, [counts]);

  // Long-press (-1) vs Tap (+1)
  const holdTimerRef = useRef<number | undefined>(undefined);
  const didLongPressRef = useRef(false);

  const checkPriorPendingGuard = (): boolean => {
    const pending = items
      .map((it, idx) => ((countsRef.current[idx] ?? 0) < it.repeat && idx < index ? idx : -1))
      .filter((idx) => idx >= 0);
    if (pending.length) {
      navigator.vibrate?.([30, 50, 30]);
      setSeqGuard({ upto: index, pending });
      return true;
    }
    return false;
  };

  const handleTapPointerDown = (e: React.PointerEvent) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (btn && btn !== e.currentTarget) return;
    didLongPressRef.current = false;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      decrementItem(index);
    }, 550);
  };

  const cancelTapHold = () => {
    window.clearTimeout(holdTimerRef.current);
  };

  const handleCounterTap = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (checkPriorPendingGuard()) return;
    incrementItem(index, 1);
  };

  // Bulk +10 & undo chip
  const hasBulkOption = currentItem.repeat >= 33;
  const segmentStep =
    currentItem.repeat <= 12
      ? 1
      : currentItem.repeat <= 120
        ? 10
        : Math.ceil(currentItem.repeat / 12);
  const ringMaskId = `dz-ring-${useId().replace(/:/g, '')}`;

  const [bulkUndo, setBulkUndo] = useState<{
    i: number;
    prev: number;
    added: number;
    key: number;
  } | null>(null);
  const bulkUndoTimerRef = useRef<number | undefined>(undefined);

  const handleBulkAdd = () => {
    if (checkPriorPendingGuard()) return;
    const prev = countsRef.current[index] ?? 0;
    const added = Math.min(10, currentItem.repeat - prev);
    if (added <= 0) return;
    incrementItem(index, 10);
    setBulkUndo({ i: index, prev, added, key: Date.now() });
    window.clearTimeout(bulkUndoTimerRef.current);
    bulkUndoTimerRef.current = window.setTimeout(() => setBulkUndo(null), 4000);
  };

  const handleUndoBulk = () => {
    if (!bulkUndo) return;
    window.clearTimeout(bulkUndoTimerRef.current);
    setIndex(bulkUndo.i);
    setItemCount(bulkUndo.i, bulkUndo.prev);
    navigator.vibrate?.(8);
    setBulkUndo(null);
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(bulkUndoTimerRef.current);
      window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  // Modals: sequential guard & YouTube video
  const [seqGuard, setSeqGuard] = useState<{ upto: number; pending: number[] } | null>(null);
  const [videoModalId, setVideoModalId] = useState<string | null>(null);

  const markCompleteCurrent = () => {
    if ((countsRef.current[index] ?? 0) >= currentItem.repeat) return;
    if (checkPriorPendingGuard()) return;
    countsRef.current = countsRef.current.map((v, i) => (i === index ? currentItem.repeat : v));
    setItemCount(index, currentItem.repeat);
    const completedAll = items.every(
      (it, idx) => idx <= index || (countsRef.current[idx] ?? 0) >= it.repeat
    );
    navigator.vibrate?.(completedAll ? [100, 80, 100, 80, 250] : [70, 60, 90]);
    if (completedAll) playCompletionFanfare();
    scheduleAutoAdvance(index);
  };

  const markAllUpToCurrent = () => {
    if (!seqGuard) return;
    const { upto, pending } = seqGuard;
    for (const i of [...pending, upto]) {
      countsRef.current = countsRef.current.map((v, k) => (k === i ? items[i].repeat : v));
      setItemCount(i, items[i].repeat);
    }
    setSeqGuard(null);
    const completedAll = items.every(
      (it, idx) => idx <= upto || (countsRef.current[idx] ?? 0) >= it.repeat
    );
    navigator.vibrate?.(completedAll ? [100, 80, 100, 80, 250] : [70, 60, 90]);
    if (completedAll) playCompletionFanfare();
    scheduleAutoAdvance(upto);
  };

  const jumpToFirstPending = () => {
    if (!seqGuard) return;
    setIndex(seqGuard.pending[0]);
    setSeqGuard(null);
  };

  // Translation expand & Keutamaan accordion
  const [expandedTrans, setExpandedTrans] = useState(false);
  useEffect(() => setExpandedTrans(false), [index]);
  const [expandedKeutamaan, setExpandedKeutamaan] = useState(false);

  // ETA helper
  const remainingCount = items.reduce(
    (sum, item, idx) => sum + Math.max(0, item.repeat - (counts[idx] ?? 0)),
    0
  );
  const etaLabel = (() => {
    if (!medianPaceSec || remainingCount === 0) return null;
    const sec = remainingCount * medianPaceSec;
    return sec < 60 ? '< 1 mnt lagi' : `± ${Math.round(sec / 60)} mnt lagi`;
  })();

  // Audio Playback
  const prefetchAudioAt = (idx: number) => {
    if (idx < 0 || idx >= items.length) return;
    for (const url of getAllCacheableAudioUrls([items[idx]])) {
      if (cachingSetRef.current.has(url)) continue;
      cachingSetRef.current.add(url);
      cacheAudioUrl(url)
        .then(async (ok) => {
          if (!ok) return;
          const cached = await getCachedAudioUrls();
          setCachedCount(allAudioUrls.filter((u) => cached.has(u)).length);
        })
        .catch(() => undefined)
        .finally(() => cachingSetRef.current.delete(url));
    }
  };

  const startAudioForItem = (idx: number): boolean => {
    const item = items[idx];
    const doneCount = countsRef.current[idx] ?? 0;
    const localUrl = getAudioUrl(item.id);

    if (item.quranRef && !localUrl) {
      const rem = item.repeat - (audioModeRef.current === 'follow' ? doneCount : 0);
      if (rem <= 0) return false;
      prefetchAudioAt(idx);
      prefetchAudioAt(idx + 1);
      readerPlayingRef.current = true;
      void playQueue([
        {
          surah: item.quranRef.surah,
          from: item.quranRef.ayahFrom,
          to: item.quranRef.ayahTo,
          repeat: rem,
          itemIndex: idx,
          basmalah:
            item.quranRef.ayahFrom === 1 &&
            item.quranRef.surah !== 1 &&
            item.quranRef.surah !== 9,
        },
      ]);
      return true;
    }

    if (!localUrl || (audioModeRef.current === 'follow' && doneCount >= item.repeat)) {
      return false;
    }
    prefetchAudioAt(idx);
    prefetchAudioAt(idx + 1);
    const countPerPlay = getAudioCountPerPlay(item.id);
    const remaining = item.repeat - doneCount;
    const repeat =
      audioModeRef.current === 'follow' ? Math.max(1, Math.ceil(remaining / countPerPlay)) : 1;
    readerPlayingRef.current = true;
    const tracks: QueueTrack[] = [{ url: localUrl, itemIndex: idx, repeat }];
    void playQueue(tracks);
    return true;
  };

  const hasAudioForItem = (idx: number) => Boolean(items[idx].quranRef || getAudioUrl(items[idx].id));

  const togglePlayPause = () => {
    if (isLoading) return;
    if (!hasAudioForItem(index)) {
      showToast('Audio', 'Audio belum tersedia untuk dzikir ini.', 1800);
      return;
    }
    if (isPlaying) {
      pauseAudio();
      return;
    }
    if (readerPlayingRef.current && !audioState.playing && audioState.currentKey) {
      void resumeAudio();
      return;
    }
    if (startAudioForItem(index)) {
      unlockWebAudio();
    } else {
      showToast('Audio', 'Dzikir ini sudah selesai dibaca.', 1500);
    }
  };

  useEffect(() => {
    setRepeatEndCallback((itemIdx, isEnd) => {
      if (itemIdx < 0 || !items[itemIdx]) return;
      if (audioModeRef.current === 'follow') {
        const inc = getAudioUrl(items[itemIdx].id) ? getAudioCountPerPlay(items[itemIdx].id) : 1;
        incrementItem(itemIdx, inc);
      } else if (isEnd) {
        scheduleAutoAdvance(itemIdx);
      }
    });
    setAudioSpeed(audioSpeed);
    return () => {
      setRepeatEndCallback(null);
      stopAudio();
      setAudioSpeed(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!readerPlayingRef.current) return;
    if (hasAudioForItem(index)) {
      startAudioForItem(index);
    } else {
      readerPlayingRef.current = false;
      stopAudio();
      showToast('Audio', 'Audio belum tersedia — lanjutkan dzikir ini manual.', 2200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const isPlaying = readerPlayingRef.current && audioState.playing;
  const isLoading = readerPlayingRef.current && audioState.loading;
  isAudioPlayingRef.current = isPlaying || Boolean(videoModalId);

  useEffect(() => {
    setAnalyticsMediaActive(isPlaying || Boolean(videoModalId));
    return () => {
      setAnalyticsMediaActive(false);
    };
  }, [isPlaying, videoModalId]);

  // Segment-based automatic counting for multi-repeat MP3 files
  useEffect(() => {
    if (!isPlaying || audioMode !== 'follow') return;
    const item = items[index];
    const url = getAudioUrl(item.id);
    const segments = getAudioSegments(item.id);
    if (!url || !segments) return;

    const interval = window.setInterval(() => {
      if (getAudioState().currentKey !== url) return;
      const t = getAudioCurrentTime() + 0.2;
      const reached = Math.min(segments.filter((s) => t >= s).length, item.repeat - 1);
      const cur = countsRef.current[index] ?? 0;
      if (reached > cur) {
        incrementItem(index, reached - cur);
      }
    }, 100);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, audioMode, index]);

  const changeAudioMode = (mode: 'follow' | 'listen') => {
    setAudioMode(mode);
    localStorage.setItem(AUDIO_MODE_KEY, mode);
  };

  const changeAudioSpeed = (speed: number) => {
    setAudioSpeedState(speed);
    localStorage.setItem(AUDIO_SPEED_KEY, String(speed));
    setAudioSpeed(speed);
  };

  const changeAudioVolume = (vol: number) => {
    setAudioVolumeState(vol);
    setAudioVolume(vol);
  };

  const cycleSpeed = () => {
    const nextIdx = (AUDIO_SPEEDS.indexOf(audioSpeed) + 1) % AUDIO_SPEEDS.length;
    changeAudioSpeed(AUDIO_SPEEDS[nextIdx]);
    navigator.vibrate?.(10);
  };

  const handleToggleOfflineCache = async () => {
    if (!allAudioUrls.length || downloadingAll) return;
    setDownloadingAll(true);
    setDownloadProgress({ done: 0, total: allAudioUrls.length });
    try {
      const existing = await getCachedAudioUrls();
      if (allAudioUrls.every((u) => existing.has(u))) {
        await uncacheAudioUrls(allAudioUrls);
        setCachedCount(0);
        showToast('Audio offline', 'Unduhan dzikir dihapus dari perangkat.', 2200);
        return;
      }
      let done = 0;
      for (let i = 0; i < allAudioUrls.length; i++) {
        if (existing.has(allAudioUrls[i]) || (await cacheAudioUrl(allAudioUrls[i]))) {
          done++;
        }
        setDownloadProgress({ done: i + 1, total: allAudioUrls.length });
        setCachedCount(done);
      }
      showToast(
        'Audio offline',
        done === allAudioUrls.length
          ? `${done} audio siap diputar offline.`
          : `${done} dari ${allAudioUrls.length} audio tersimpan.`,
        2400
      );
    } catch {
      showToast('Audio offline', 'Status unduhan tidak dapat diperbarui.', 2200);
    } finally {
      setDownloadingAll(false);
      setDownloadProgress(null);
    }
  };

  const resetAllProgress = () => {
    items.forEach((_, idx) => localStorage.setItem(progressKey(idx), '0'));
    setCounts(items.map(() => 0));
    setIndex(0);
    setTimerState({ startAt: Date.now(), netMs: 0 });
    setShowMenu(false);
    showToast('Reset', 'Semua progres dzikir direset');
  };

  const handleCopyText = async () => {
    await navigator.clipboard?.writeText(
      `${currentItem.arabic}\n\n${currentItem.latin}\n\n${currentItem.translation}`
    );
    showToast('Salin', 'Teks berhasil disalin!', 1200);
  };

  const handleShareText = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${title} - ${currentItem.title}`,
          text: `${currentItem.arabic}\n\n${currentItem.latin}\n\n${currentItem.translation}`,
        });
        return;
      } catch {
        // fallback copy
      }
    }
    await handleCopyText();
  };

  const updateFont = (id: string, size: number) => {
    setFontId(id);
    setFontSize(size);
    localStorage.setItem(FONT_STORAGE_KEY, id);
    localStorage.setItem(FONT_SIZE_KEY, String(size));
  };

  const nudgeFontSize = (delta: number) => {
    updateFont(fontId, Math.max(14, Math.min(48, fontSize + delta)));
  };

  const resetSettingsToDefault = () => {
    updateFont('naskh', 26);
    changeAudioMode('follow');
    changeAudioSpeed(1);
    changeAudioVolume(1);
    setShowCounter(true);
    localStorage.setItem(COUNTER_KEY, 'true');
    setShowLatin(true);
    localStorage.setItem(LATIN_KEY, 'true');
    setFullTrans(false);
    localStorage.setItem(FULL_TRANS_KEY, '0');
    showToast('Pengaturan', 'Pengaturan bacaan dikembalikan ke default.', 2000);
  };

  const copySettingsConfig = async () => {
    const payload = {
      font: fontId,
      fontSize,
      showLatin,
      fullTranslation: fullTrans,
      audioMode,
      audioSpeed,
      audioVolume,
      showCounter,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      showToast('Pengaturan', 'Konfigurasi berhasil disalin.', 1800);
    } catch {
      showToast('Pengaturan', 'Konfigurasi tidak dapat disalin di perangkat ini.', 2200);
    }
  };

  // Completion Celebration Screen
  if (isAllDone && !reviewAfterComplete) {
    const totalRepeats = items.reduce((s, it) => s + it.repeat, 0);
    const streak = getDzikirStreak(getDzikirDailyLog()).current;
    const otherDone = getDzikirProgressRatio(isPagi ? 'Dzikir Petang' : 'Dzikir Pagi') >= 1;
    const suggestPetang = isPagi && !otherDone && new Date().getHours() >= 15;
    const nowTime = TIME_FMT.format(new Date());

    let challengeDayDone: number | null = null;
    try {
      const c = getDzikirChallenge();
      if (c) {
        const dayIdx = Math.floor((Date.now() - c.startMs) / 864e5);
        if (dayIdx >= 0 && dayIdx < c.duration && c.daily[dayIdx]) {
          challengeDayDone = dayIdx + 1;
        }
      }
    } catch {
      // ignore
    }

    const sceneImg = isPagi ? pagiSceneImg : petangSceneImg;

    return (
      <div className="flex h-full flex-col overflow-y-auto bg-white text-center">
        <div className="home-enter relative w-full shrink-0" style={{ backgroundColor: theme.primary }}>
          <img
            src={sceneImg}
            alt={`Masjid ${title}`}
            referrerPolicy="no-referrer"
            className="h-48 w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,20,35,0.36) 0%, transparent 45%, rgba(10,20,35,0.32) 100%)',
            }}
          />
          <div
            className="absolute left-3"
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 10px)' }}
          >
            <button
              type="button"
              aria-label="Kembali"
              onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: 'rgba(17,24,39,0.38)', backdropFilter: 'blur(4px)' }}
            >
              <ArrowLeft size={19} strokeWidth={1.75} />
            </button>
          </div>
          <div className="absolute inset-x-0 -bottom-9 flex justify-center">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span
                className="absolute inset-0 rounded-full bg-white"
                style={{ boxShadow: '0 10px 22px rgba(30,58,95,0.22)' }}
              />
              <span
                className="absolute inset-1 rounded-full"
                style={{ border: '1px solid rgba(30,58,95,0.15)' }}
              />
              <span
                className="absolute inset-3 flex items-center justify-center rounded-full"
                style={{
                  background: theme.sealGradient,
                  boxShadow: '0 10px 20px rgba(30,58,95,0.30)',
                }}
              >
                <AnimatedCheckIcon checked pop size={30} color={GOLD} />
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center px-6 pb-8">
          <p
            className="home-enter mt-12 text-[11px] font-bold uppercase tracking-[0.24em] text-gray-400"
            style={{ animationDelay: '60ms' }}
          >
            {otherDone ? 'Dzikir pagi & petang lengkap' : `${title} selesai`} · {nowTime}
          </p>
          <p
            dir="rtl"
            className="home-enter mt-2"
            style={{
              fontFamily: "'Noto Naskh Arabic', serif",
              fontSize: 46,
              lineHeight: 1.6,
              color: NAVY,
              animationDelay: '110ms',
            }}
          >
            ٱلْحَمْدُ لِلَّهِ
          </p>
          <p
            className="home-enter mt-3 max-w-[280px] text-sm leading-relaxed text-gray-500"
            style={{ animationDelay: '160ms' }}
          >
            Semoga Allah menerima dzikirmu dan menjaga{' '}
            {isPagi ? 'harimu hingga petang' : 'malammu hingga pagi'}.
          </p>

          <div
            className="home-enter mt-7 flex w-full max-w-xs justify-center"
            style={{ animationDelay: '210ms' }}
          >
            <div className="flex items-center gap-3 rounded-2xl border border-gray-200 px-6 py-3.5">
              <CalendarCheck size={21} strokeWidth={1.75} style={{ color: GOLD }} />
              <p className="text-2xl font-black leading-none" style={{ color: NAVY }}>
                {streak}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                hari beruntun
              </p>
            </div>
          </div>

          {timerState.netMs >= 10000 && (
            <p
              className="home-enter mt-3 text-xs font-semibold tabular-nums text-gray-500"
              style={{ animationDelay: '230ms' }}
            >
              Waktu bersih {netLabel} · total sejak mulai {grossLabel}
            </p>
          )}

          {challengeDayDone !== null && (
            <p
              className="home-enter mt-3.5 rounded-full px-4 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: 'rgba(232,185,48,0.15)',
                color: '#9B7510',
                animationDelay: '260ms',
              }}
            >
              Tantangan dzikir hari ke-{challengeDayDone} tercatat
            </p>
          )}

          <div
            className="home-enter mt-8 flex w-full max-w-xs flex-col gap-2.5"
            style={{ animationDelay: '290ms' }}
          >
            {suggestPetang && (
              <button
                type="button"
                onClick={() => navigate('/dzikir/petang')}
                className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white active:scale-[0.98]"
                style={{ backgroundColor: NAVY, transition: 'transform 120ms' }}
              >
                <ArrowRightCircle size={17} strokeWidth={1.75} />
                Lanjut Dzikir Petang
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/tracker/dzikir')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold active:scale-[0.98]"
              style={
                suggestPetang
                  ? { border: '1px solid #e5e7eb', color: NAVY, transition: 'transform 120ms' }
                  : { backgroundColor: NAVY, color: '#fff', transition: 'transform 120ms' }
              }
            >
              <Home size={17} strokeWidth={1.75} />
              Kembali ke Beranda
            </button>

            <button
              type="button"
              disabled={sharingCard}
              onClick={async () => {
                setSharingCard(true);
                navigator.vibrate?.(10);
                try {
                  const shared = await shareAchievement({
                    title,
                    bothDone: otherDone,
                    bacaan: items.length,
                    hitungan: totalRepeats,
                    streak,
                    challengeDay: challengeDayDone,
                  });
                  if (!shared) {
                    showToast(
                      'Bagikan',
                      'Caption disalin — perangkat tidak mendukung share gambar.',
                      2500
                    );
                  }
                } finally {
                  setSharingCard(false);
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold active:scale-[0.98]"
              style={{
                backgroundColor: 'rgba(232,185,48,0.16)',
                color: '#9B7510',
                border: '1px solid rgba(200,155,18,0.35)',
                transition: 'transform 120ms',
              }}
            >
              {sharingCard ? (
                <Loader2 size={17} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <Share2 size={17} strokeWidth={1.75} />
              )}
              {sharingCard ? 'Menyiapkan gambar…' : 'Bagikan Pencapaian'}
            </button>

            <button
              type="button"
              onClick={() => {
                setReviewAfterComplete(true);
                setIndex(0);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 py-3 text-sm font-semibold active:scale-[0.98]"
              style={{ color: NAVY, transition: 'transform 120ms' }}
            >
              <RefreshCw size={16} strokeWidth={1.75} />
              Tinjau Bacaan Kembali
            </button>

            <button
              type="button"
              onClick={() => navigate('/tracker/dzikir')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 py-3 text-sm font-semibold active:scale-[0.98]"
              style={{ color: NAVY, transition: 'transform 120ms' }}
            >
              <Calendar size={16} strokeWidth={1.75} />
              Lihat Kalender Dzikir
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentYtId = getYouTubeId(currentItem.id);
  const currentKeutamaan = DZIKIR_KEUTAMAAN[currentItem.id];
  const counterRingCircumference = 2 * Math.PI * 74;
  const counterFraction = currentItem.repeat
    ? Math.min(1, currentCount / currentItem.repeat)
    : 0;
  const completedCountTotal = counts.filter((c, i) => (c ?? 0) >= items[i].repeat).length;

  return (
    <PageShell
      title={title}
      color={theme.primary}
      bgClass="bg-white"
      onBack={handleBack}
      actions={
        <>
          <button
            type="button"
            className="p-2"
            title="Mode fokus"
            aria-label="Mode fokus"
            onClick={() => setFocusMode(true)}
          >
            <Maximize2 size={19} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="p-2"
            title="Menu"
            onClick={() => setShowMenu((v) => !v)}
          >
            <MoreVertical size={19} strokeWidth={1.75} />
          </button>
        </>
      }
    >
      {showMenu && (
        <div className="absolute inset-0 z-30" onClick={() => setShowMenu(false)}>
          <div
            className="absolute right-3 rounded-xl bg-white py-2 shadow-lg"
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 52px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-800 active:bg-gray-100"
              onClick={() => {
                setSettingsTab('display');
                setShowSettings(true);
                setShowMenu(false);
              }}
            >
              <Settings size={17} strokeWidth={1.75} />
              Pengaturan Bacaan
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-800 active:bg-gray-100"
              onClick={() => {
                if (isPlaying) pauseAudio();
                setPocketMode(true);
                setShowMenu(false);
              }}
            >
              <Smartphone size={17} strokeWidth={1.75} />
              Mode saku
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-800 active:bg-gray-100"
              onClick={() => {
                setShowMenu(false);
                void handleShareText();
              }}
            >
              <Share2 size={17} strokeWidth={1.75} />
              Bagikan
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-800 active:bg-gray-100"
              onClick={() => {
                setShowMenu(false);
                void handleCopyText();
              }}
            >
              <Copy size={17} strokeWidth={1.75} />
              Salin
            </button>
            <div className="my-1 border-t border-gray-100" />
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-800 active:bg-gray-100"
              onClick={() => {
                setItemCount(index, 0);
                setShowMenu(false);
              }}
            >
              <RotateCcw size={17} strokeWidth={1.75} />
              Ulang Dzikir Ini
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-600 active:bg-gray-100"
              onClick={resetAllProgress}
            >
              <Trash2 size={17} strokeWidth={1.75} />
              Reset Semua Progres
            </button>
          </div>
        </div>
      )}

      {pocketMode && (
        <div
          className="fixed inset-0 z-[60] flex select-none flex-col items-center justify-center bg-black"
          style={{ WebkitTouchCallout: 'none' }}
          onClick={() =>
            hasPriorPending ? navigator.vibrate?.([30, 50, 30]) : handleCounterTap()
          }
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            aria-label="Keluar mode saku"
            className="absolute right-3 rounded-full px-3 py-1.5 text-xs font-semibold text-white/30"
            style={{
              top: 'calc(env(safe-area-inset-top, 0px) + 10px)',
              border: '1px solid rgba(255,255,255,0.15)',
            }}
            onClick={(e) => {
              e.stopPropagation();
              setPocketMode(false);
            }}
          >
            Keluar
          </button>
          <p className="text-xs font-semibold text-white/25">
            {currentItem.title} · {index + 1}/{items.length}
          </p>
          <p className="mt-2 font-mono text-[72px] font-bold leading-none tabular-nums text-white/30">
            {currentCount}
            <span className="text-2xl text-white/15">/{currentItem.repeat}</span>
          </p>
          <p className="mt-6 max-w-[260px] text-center text-[11px] leading-relaxed text-white/20">
            {hasPriorPending
              ? `${priorPendingIdxs.length} dzikir sebelumnya belum selesai. Keluar mode saku untuk menandainya.`
              : 'Ketuk di mana saja untuk menghitung. Getar menandai tiap hitungan.'}
          </p>
        </div>
      )}

      {focusMode && (
        <div
          className="fixed inset-0 z-50 flex select-none flex-col text-white"
          style={{
            background: `linear-gradient(160deg, ${NAVY}, #16283F)`,
            paddingTop: 'env(safe-area-inset-top, 0px)',
            WebkitTouchCallout: 'none',
          }}
          onClick={handleCounterTap}
          onPointerDown={handleTapPointerDown}
          onPointerUp={cancelTapHold}
          onPointerLeave={cancelTapHold}
          onPointerCancel={cancelTapHold}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex items-center px-3 py-2">
            <span className="flex-1 text-sm font-semibold text-white/70">
              {title} • {index + 1}/{items.length}
            </span>
            <button
              type="button"
              aria-label="Keluar mode fokus"
              className="p-2"
              onClick={(e) => {
                e.stopPropagation();
                setFocusMode(false);
              }}
            >
              <Minimize2 size={20} strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-2">
            <p className="text-center text-lg font-bold" style={{ color: GOLD }}>
              {currentItem.title}
            </p>
            <p
              dir="rtl"
              className="mt-4 text-center text-white"
              style={{
                fontFamily: fontCss,
                fontSize: fontSize + 2,
                lineHeight: 2,
                whiteSpace: 'pre-line',
              }}
            >
              {currentItem.arabic}
            </p>
            {showLatin && currentItem.latin && (
              <p
                className="mt-3 text-center text-[13px] italic leading-relaxed"
                style={{ color: 'rgba(232,185,48,0.85)' }}
              >
                {currentItem.latin}
              </p>
            )}
            <p className="mt-4 text-center text-sm leading-relaxed text-white/70">
              {currentItem.translation}
            </p>
          </div>

          <div className="flex flex-col items-center pb-8">
            <p className="font-mono text-[64px] font-bold leading-none tabular-nums" style={{ color: GOLD }}>
              {currentCount}
              <span className="text-2xl text-white/50">/{currentItem.repeat}</span>
            </p>
            <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, (currentCount / currentItem.repeat) * 100)}%`,
                  backgroundColor: GOLD,
                }}
              />
            </div>
            <div className="mt-3 flex h-9 items-center gap-3">
              <p className="text-xs text-white/50">
                {hasPriorPending
                  ? `${priorPendingIdxs.length} dzikir sebelumnya belum selesai · tap utk lihat`
                  : 'Tap untuk hitung · tahan untuk −1'}
              </p>
              {hasBulkOption && currentCount < currentItem.repeat && !hasPriorPending && (
                <button
                  type="button"
                  aria-label={`Tambah ${Math.min(10, currentItem.repeat - currentCount)} hitungan`}
                  className="rounded-full px-3 py-1.5 text-xs font-bold active:scale-95"
                  style={{
                    backgroundColor: 'rgba(232,185,48,0.2)',
                    color: GOLD,
                    border: '1px solid rgba(232,185,48,0.4)',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleBulkAdd();
                  }}
                >
                  +{Math.min(10, currentItem.repeat - currentCount)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex h-full flex-col px-3 pb-2 pt-2">
        {/* Horizontal Item Pill Strip */}
        <div
          ref={pillStripRef}
          className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
          style={{ scrollbarWidth: 'none' }}
        >
          {items.map((item, idx) => {
            const done = (counts[idx] ?? 0) >= item.repeat;
            const cur = idx === index;
            return (
              <button
                key={item.id}
                type="button"
                data-cur={cur}
                onClick={() => setIndex(idx)}
                className="flex h-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all"
                style={
                  cur
                    ? { width: 32, backgroundColor: NAVY, color: '#fff' }
                    : done
                      ? { width: 28, backgroundColor: 'rgba(232,185,48,0.20)', color: '#9B7510' }
                      : { width: 28, backgroundColor: '#eef0f3', color: '#9ca3af' }
                }
              >
                {done && !cur ? <Check size={14} strokeWidth={2.25} /> : idx + 1}
              </button>
            );
          })}
        </div>

        {/* Main Swipeable Dzikir Card */}
        <div
          className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const dx = e.changedTouches[0].clientX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(dx) > 60) {
              if (dx < 0 && index < items.length - 1) setIndex(index + 1);
              else if (dx > 0 && index > 0) setIndex(index - 1);
            }
          }}
        >
          <div
            className="relative flex items-center justify-center px-4 py-2.5 transition-colors duration-300"
            style={{
              background: isCurrentDone
                ? 'linear-gradient(135deg, #C99B12, #9B7510)'
                : theme.headerGradient,
            }}
          >
            <span
              className="absolute left-3 rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
            >
              {currentItem.repeat}×
            </span>
            <h2 className="px-10 text-center text-lg font-bold text-white">{currentItem.title}</h2>
            {currentYtId && (
              <button
                type="button"
                title="Tonton video bacaan ini"
                aria-label="Tonton video bacaan ini"
                onClick={() => {
                  if (isPlaying) pauseAudio();
                  setVideoModalId(currentYtId);
                }}
                className={`absolute ${
                  isCurrentDone ? 'right-11' : 'right-2'
                } flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white active:scale-95`}
              >
                <Video size={17} strokeWidth={1.75} />
              </button>
            )}
            {isCurrentDone && (
              <CheckCircle2 size={22} strokeWidth={1.75} className="absolute right-3 text-white" />
            )}
          </div>

          <div key={index} className="dz-enter flex-1 overflow-y-auto px-4 py-3 pb-16">
            <p
              dir="rtl"
              className="text-center text-gray-900"
              style={{
                fontFamily: fontCss,
                fontSize,
                lineHeight: 1.9,
                whiteSpace: 'pre-line',
              }}
            >
              {currentItem.arabic}
            </p>

            {showLatin && currentItem.latin && (
              <p
                className="mt-3 text-center text-[13px] italic leading-relaxed"
                style={{ color: '#9B7510' }}
              >
                {currentItem.latin}
              </p>
            )}

            {currentItem.translation.length > TRANSLATION_TRUNCATE_LEN && !fullTrans ? (
              <div className="mt-3 text-center">
                <p
                  className={`text-[15px] leading-relaxed text-gray-700 ${
                    expandedTrans ? '' : 'line-clamp-3'
                  }`}
                >
                  {currentItem.translation}
                </p>
                <button
                  type="button"
                  onClick={() => setExpandedTrans((v) => !v)}
                  className="mt-1 inline-flex items-center gap-0.5 text-xs font-bold"
                  style={{ color: NAVY }}
                >
                  {expandedTrans ? 'Ringkas' : 'Selengkapnya'}
                  {expandedTrans ? (
                    <ChevronUp size={16} strokeWidth={1.75} />
                  ) : (
                    <ChevronDown size={16} strokeWidth={1.75} />
                  )}
                </button>
              </div>
            ) : (
              <p className="mt-3 text-center text-[15px] leading-relaxed text-gray-700">
                {currentItem.translation}
              </p>
            )}

            {currentKeutamaan && (
              <div
                className="mx-auto mt-4 max-w-md rounded-xl border"
                style={{
                  borderColor: 'rgba(200,155,18,0.30)',
                  backgroundColor: 'rgba(232,185,48,0.07)',
                }}
              >
                <button
                  type="button"
                  aria-expanded={expandedKeutamaan}
                  onClick={() => setExpandedKeutamaan((v) => !v)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold"
                  style={{ color: '#9B7510' }}
                >
                  <Award size={16} strokeWidth={1.75} />
                  <span className="flex-1">Keutamaan</span>
                  {expandedKeutamaan ? (
                    <ChevronUp size={16} strokeWidth={1.75} />
                  ) : (
                    <ChevronDown size={16} strokeWidth={1.75} />
                  )}
                </button>
                {expandedKeutamaan && (
                  <div className="px-3 pb-3 text-left">
                    <p className="text-[13px] leading-relaxed text-gray-700">
                      {currentKeutamaan.text}
                    </p>
                    <p className="mt-1.5 text-[11px] font-semibold text-gray-400">
                      {currentKeutamaan.source}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Floating Text Size Stepper */}
          <div className="absolute bottom-16 right-3 z-10">
            <div
              role="group"
              aria-label="Pengaturan ukuran teks"
              className="flex items-center rounded-xl border p-1 shadow-md backdrop-blur-md"
              style={{
                backgroundColor: 'rgba(255,255,255,0.94)',
                borderColor: 'rgba(30,58,95,0.12)',
              }}
            >
              <button
                type="button"
                title="Perkecil ukuran teks"
                aria-label="Perkecil ukuran teks"
                disabled={fontSize <= 14}
                onClick={() => nudgeFontSize(-2)}
                className="flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-100 active:scale-95 disabled:opacity-35"
              >
                A−
              </button>
              <span className="mx-0.5 h-6 w-px bg-gray-200" aria-hidden="true" />
              <output
                aria-live="polite"
                className="min-w-8 text-center text-sm font-bold tabular-nums"
                style={{ color: NAVY }}
              >
                {fontSize}
              </output>
              <span className="mx-0.5 h-6 w-px bg-gray-200" aria-hidden="true" />
              <button
                type="button"
                title="Perbesar ukuran teks"
                aria-label="Perbesar ukuran teks"
                disabled={fontSize >= 48}
                onClick={() => nudgeFontSize(2)}
                className="flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-100 active:scale-95 disabled:opacity-35"
              >
                A+
              </button>
            </div>
          </div>

          {/* Audio & Settings Bar */}
          <div
            className={`${
              hasAudioForItem(index) ? 'grid grid-cols-5' : 'grid grid-cols-2'
            } w-full items-center justify-items-center rounded-b-xl px-2 py-2`}
            style={{ backgroundColor: NAVY }}
          >
            <button
              type="button"
              title="Pengaturan bacaan"
              aria-label="Pengaturan bacaan"
              onClick={() => {
                setSettingsTab('display');
                setShowSettings(true);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95 max-[360px]:h-9 max-[360px]:w-9"
            >
              <Settings size={18} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              title={
                audioMode === 'follow'
                  ? 'Ikuti & Hitung aktif; ketuk untuk Dengarkan Saja'
                  : 'Dengarkan Saja aktif; ketuk untuk Ikuti & Hitung'
              }
              aria-label={
                audioMode === 'follow'
                  ? 'Mode Ikuti dan Hitung; ketuk untuk Dengarkan Saja'
                  : 'Mode Dengarkan Saja; ketuk untuk Ikuti & Hitung'
              }
              aria-pressed={audioMode === 'listen'}
              onClick={() => changeAudioMode(audioMode === 'follow' ? 'listen' : 'follow')}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-transform active:scale-95 max-[360px]:h-9 max-[360px]:w-9"
            >
              <Headphones size={18} strokeWidth={1.75} style={{ color: audioMode === 'follow' ? GOLD : '#fff' }} />
            </button>

            {hasAudioForItem(index) && (
              <>
                <button
                  type="button"
                  title={isPlaying ? 'Jeda murottal' : 'Putar murottal'}
                  aria-label={isPlaying ? 'Jeda murottal' : 'Putar murottal'}
                  aria-pressed={isPlaying}
                  onClick={togglePlayPause}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform active:scale-95 max-[360px]:h-9 max-[360px]:w-9"
                  style={{ backgroundColor: GOLD }}
                >
                  {isPlaying ? (
                    <Pause size={19} strokeWidth={1.75} style={{ color: NAVY }} />
                  ) : isLoading ? (
                    <Loader2 size={19} strokeWidth={1.75} className="animate-spin" style={{ color: NAVY }} />
                  ) : (
                    <Play size={19} strokeWidth={1.75} style={{ color: NAVY }} />
                  )}
                </button>

                <div ref={volumePopoverRef} className="relative shrink-0">
                  <button
                    type="button"
                    title={`Volume audio ${Math.round(audioVolume * 100)}%`}
                    aria-label={`Atur volume audio, ${Math.round(audioVolume * 100)} persen`}
                    aria-expanded={showVolumePopover}
                    aria-controls="dzikir-volume-popover"
                    onClick={() => setShowVolumePopover((v) => !v)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95 max-[360px]:h-9 max-[360px]:w-9"
                  >
                    {audioVolume === 0 ? (
                      <VolumeX size={18} strokeWidth={1.75} />
                    ) : audioVolume < 0.5 ? (
                      <Volume1 size={18} strokeWidth={1.75} />
                    ) : (
                      <Volume2 size={18} strokeWidth={1.75} />
                    )}
                  </button>
                  {showVolumePopover && (
                    <div
                      id="dzikir-volume-popover"
                      role="group"
                      aria-label="Volume audio"
                      className="absolute bottom-full right-0 z-30 mb-2 w-44 rounded-xl border p-3 text-left shadow-xl"
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.98)',
                        borderColor: 'rgba(30,58,95,0.12)',
                      }}
                    >
                      <div
                        className="mb-2 flex items-center justify-between text-xs font-semibold"
                        style={{ color: NAVY }}
                      >
                        <span>Volume</span>
                        <span>{Math.round(audioVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={audioVolume}
                        onChange={(e) => changeAudioVolume(Number(e.currentTarget.value))}
                        className="w-full"
                        style={{ accentColor: GOLD }}
                        aria-label="Atur volume audio"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label={`Kecepatan audio ${audioSpeed} kali; ketuk untuk mengubah`}
                  title="Ketuk untuk mengubah kecepatan audio"
                  onClick={cycleSpeed}
                  className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full bg-white/10 px-1 text-[10px] font-bold text-white max-[360px]:h-9 max-[360px]:min-w-9"
                >
                  {audioSpeed}×
                </button>
              </>
            )}
          </div>
        </div>

        {/* Circular Tasbih Counter Area */}
        {showCounter && (
          <div className="mt-3 flex items-start justify-center gap-6">
            <div className="flex flex-col items-center gap-1 pt-7">
              <button
                type="button"
                onClick={() => setItemCount(index, 0)}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm active:scale-95"
                style={{ color: NAVY, transition: 'transform 120ms' }}
                aria-label="Ulangi dzikir ini"
              >
                <RotateCcw size={19} strokeWidth={1.75} />
              </button>
              <span className="text-[10px] font-semibold text-gray-400">Reset</span>
            </div>

            <div className="relative flex flex-col items-center">
              <button
                type="button"
                aria-label={
                  hasPriorPending
                    ? 'Dzikir sebelumnya belum selesai, ketuk untuk melihat'
                    : 'Hitung dzikir'
                }
                onClick={handleCounterTap}
                onPointerDown={handleTapPointerDown}
                onPointerUp={cancelTapHold}
                onPointerLeave={cancelTapHold}
                onPointerCancel={cancelTapHold}
                onContextMenu={(e) => e.preventDefault()}
                className="relative flex h-[150px] w-[150px] select-none items-center justify-center active:scale-[0.97]"
                style={{ transition: 'transform 100ms', WebkitTouchCallout: 'none' }}
              >
                <svg width={150} height={150} viewBox="0 0 160 160">
                  {currentItem.repeat > 1 && (
                    <defs>
                      <mask id={ringMaskId} maskUnits="userSpaceOnUse" x={0} y={0} width={160} height={160}>
                        <rect width={160} height={160} fill="#fff" />
                        {Array.from({ length: Math.ceil(currentItem.repeat / segmentStep) }, (_, k) => {
                          const angle =
                            ((k * segmentStep) / currentItem.repeat) * 2 * Math.PI - Math.PI / 2;
                          return (
                            <line
                              key={k}
                              x1={80 + 66 * Math.cos(angle)}
                              y1={80 + 66 * Math.sin(angle)}
                              x2={80 + 82 * Math.cos(angle)}
                              y2={80 + 82 * Math.sin(angle)}
                              stroke="#000"
                              strokeWidth={segmentStep === 1 ? 5 : 3.5}
                            />
                          );
                        })}
                      </mask>
                    </defs>
                  )}
                  <g mask={currentItem.repeat > 1 ? `url(#${ringMaskId})` : undefined}>
                    <circle
                      cx={80}
                      cy={80}
                      r={74}
                      fill="none"
                      stroke="#e5e7eb"
                      strokeWidth={7}
                    />
                    <circle
                      cx={80}
                      cy={80}
                      r={74}
                      fill="none"
                      stroke={GOLD}
                      strokeWidth={7}
                      strokeLinecap="round"
                      strokeDasharray={counterRingCircumference}
                      strokeDashoffset={counterRingCircumference * (1 - counterFraction)}
                      transform="rotate(-90 80 80)"
                      style={{ transition: 'stroke-dashoffset 300ms' }}
                    />
                  </g>
                </svg>
                <span
                  className="absolute inset-[16px] flex items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: hasPriorPending
                      ? 'rgba(107,114,128,0.12)'
                      : isCurrentDone
                        ? 'rgba(232,185,48,0.16)'
                        : '#f3f4f6',
                  }}
                >
                  <span
                    key={currentCount}
                    className="count-pop text-[52px] font-black"
                    style={{
                      color: hasPriorPending ? '#9ca3af' : isCurrentDone ? '#9B7510' : '#1f2937',
                    }}
                  >
                    {currentCount}
                  </span>
                </span>
              </button>

              <span
                className="mt-0.5 flex h-4 items-center text-[11px] font-semibold"
                style={{ color: isCurrentDone ? '#9B7510' : '#9ca3af' }}
              >
                {bulkUndo && bulkUndo.i === index ? (
                  <>
                    +{bulkUndo.added} tercatat ·
                    <button
                      type="button"
                      onClick={handleUndoBulk}
                      className="ml-1 font-bold underline"
                      style={{ color: NAVY }}
                    >
                      Batalkan
                    </button>
                  </>
                ) : hasPriorPending ? (
                  <>
                    {priorPendingIdxs.length} dzikir sebelumnya ·
                    <button
                      type="button"
                      onClick={() => setIndex(priorPendingIdxs[0])}
                      className="ml-1 font-bold underline"
                      style={{ color: NAVY }}
                    >
                      Ke dzikir {priorPendingIdxs[0] + 1}
                    </button>
                  </>
                ) : isCurrentDone && firstPendingIdx >= 0 ? (
                  <>
                    {totalRemainingItems} belum selesai ·
                    <button
                      type="button"
                      onClick={() => setIndex(firstPendingIdx)}
                      className="ml-1 font-bold underline"
                      style={{ color: NAVY }}
                    >
                      Ke dzikir {firstPendingIdx + 1}
                    </button>
                  </>
                ) : isCurrentDone ? (
                  'Target tercapai'
                ) : (
                  `Sisa ${currentItem.repeat - currentCount} lagi`
                )}
              </span>

              {bulkUndo && bulkUndo.i === index && (
                <span
                  key={bulkUndo.key}
                  className="bulk-float pointer-events-none absolute left-1/2 top-6 text-lg font-black"
                  style={{ color: '#9B7510' }}
                >
                  +{bulkUndo.added}
                </span>
              )}

              {floatingDelta && (
                <span
                  key={floatingDelta.key}
                  className="bulk-float pointer-events-none absolute left-1/2 top-6 text-lg font-black text-gray-500"
                  onAnimationEnd={() => setFloatingDelta(null)}
                >
                  {floatingDelta.text}
                </span>
              )}

              {hasBulkOption && !isCurrentDone && !hasPriorPending && (
                <button
                  type="button"
                  onClick={handleBulkAdd}
                  aria-label={`Tambah ${Math.min(10, currentItem.repeat - currentCount)} hitungan`}
                  className="absolute -right-3 top-[106px] flex h-10 min-w-10 items-center justify-center gap-0.5 rounded-full bg-white px-2.5 text-[13px] font-bold shadow-md active:scale-95"
                  style={{
                    color: '#9B7510',
                    border: '1.5px solid rgba(232,185,48,0.6)',
                    transition: 'transform 120ms',
                  }}
                >
                  <Plus size={14} strokeWidth={2} />
                  {Math.min(10, currentItem.repeat - currentCount)}
                </button>
              )}
            </div>

            <div className="flex flex-col items-center gap-1 pt-7">
              <button
                type="button"
                onClick={markCompleteCurrent}
                disabled={isCurrentDone}
                className="flex h-12 w-12 items-center justify-center rounded-full shadow-sm active:scale-95 disabled:opacity-45"
                style={{ backgroundColor: NAVY, transition: 'transform 120ms' }}
                aria-label="Tandai selesai"
              >
                <Check size={20} strokeWidth={2} style={{ color: GOLD }} />
              </button>
              <span className="text-[10px] font-semibold text-gray-400">Selesai</span>
            </div>
          </div>
        )}

        {/* Bottom Prev / Meta / Next Footer */}
        <div
          className="mt-2 flex items-center justify-between px-1"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}
        >
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => i - 1)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm disabled:opacity-40"
            aria-label="Sebelumnya"
          >
            <ChevronLeft size={21} strokeWidth={1.75} />
          </button>

          <div className="text-center">
            <p className="text-sm font-extrabold leading-tight text-gray-800">
              {index + 1} / {items.length}
            </p>
            <p className="text-[10px] font-semibold text-gray-400">
              {completedCountTotal} selesai
              {etaLabel && ` · ${etaLabel}`}
            </p>
            {!(timerState.endAt && timerState.netMs < 10000) && (
              <p
                className="text-[10px] font-semibold tabular-nums text-gray-400"
                title="Bersih: saat halaman dzikir terbuka. Total: sejak dzikir dimulai."
              >
                Bersih {netLabel} · Total {grossLabel}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={index === items.length - 1}
            onClick={() => setIndex((i) => i + 1)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm disabled:opacity-40"
            aria-label="Berikutnya"
          >
            <ChevronRight size={21} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Video Modal */}
      {videoModalId && (
        <div
          className="sheet-backdrop absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/85 px-4"
          onClick={() => setVideoModalId(null)}
        >
          <div
            className="flex w-full max-w-sm items-center justify-between pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="truncate text-sm font-semibold text-white">{currentItem.title}</p>
            <button
              type="button"
              aria-label="Tutup video"
              className="p-1 text-white"
              onClick={() => setVideoModalId(null)}
            >
              <X size={21} strokeWidth={1.75} />
            </button>
          </div>
          <div
            className="overflow-hidden rounded-2xl bg-black"
            style={{ height: 'min(72vh, 640px)', aspectRatio: '9 / 16', maxWidth: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <iframe
              title={`Video ${currentItem.title}`}
              src={`https://www.youtube-nocookie.com/embed/${videoModalId}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
              className="h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
          <a
            href={`https://www.youtube.com/shorts/${videoModalId}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mt-3 flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white active:scale-95"
          >
            <ExternalLink size={14} strokeWidth={1.75} />
            Buka di YouTube
          </a>
        </div>
      )}

      {/* Incomplete Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          className="sheet-backdrop absolute inset-0 z-50 flex items-center justify-center bg-black/40 px-8"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white p-5 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-bold text-gray-800">Dzikir belum selesai</p>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-500">
              Masih ada {totalRemainingItems} bacaan. Progres tetap tersimpan, tapi waktu bersih
              berhenti selama halaman ditutup.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="rounded-xl py-2.5 text-sm font-bold text-white active:scale-95"
                style={{ background: theme.headerGradient }}
              >
                Lanjutkan Dzikir
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  navigate(-1);
                }}
                className="rounded-xl py-2.5 text-sm font-semibold text-red-500 active:scale-95"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reading & Audio Settings Bottom Sheet */}
      {showSettings && (
        <div className="absolute inset-0 z-40" onClick={settingsSheet.close}>
          <div
            className={`${settingsSheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40`}
          />
          <div
            ref={settingsSheet.panelRef}
            className={`${settingsSheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 max-h-[88%] overflow-y-auto rounded-t-[20px] bg-white p-5 pb-8`}
            style={{ animationDuration: settingsSheet.closing ? undefined : '420ms' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cursor-grab touch-none" {...settingsSheet.dragHandlers}>
              <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
              <div className="mt-3 flex items-center justify-between">
                <p className="text-lg font-bold text-gray-900">Pengaturan Bacaan</p>
                <button
                  type="button"
                  aria-label="Tutup pengaturan"
                  onClick={settingsSheet.close}
                  className="p-1 text-gray-400 hover:text-gray-700"
                >
                  <X size={21} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Kategori pengaturan bacaan"
              className="mt-4 grid grid-cols-2 rounded-xl bg-gray-100 p-1"
            >
              <button
                type="button"
                role="tab"
                id="dzikir-settings-tab-display"
                aria-selected={settingsTab === 'display'}
                aria-controls="dzikir-settings-panel-display"
                onClick={() => setSettingsTab('display')}
                className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors"
                style={
                  settingsTab === 'display'
                    ? { backgroundColor: NAVY, color: '#fff' }
                    : { color: '#4b5563' }
                }
              >
                <Type size={17} strokeWidth={1.75} /> Tampilan
              </button>
              <button
                type="button"
                role="tab"
                id="dzikir-settings-tab-audio"
                aria-selected={settingsTab === 'audio'}
                aria-controls="dzikir-settings-panel-audio"
                onClick={() => setSettingsTab('audio')}
                className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors"
                style={
                  settingsTab === 'audio'
                    ? { backgroundColor: NAVY, color: '#fff' }
                    : { color: '#4b5563' }
                }
              >
                <Headphones size={17} strokeWidth={1.75} /> Audio
              </button>
            </div>

            {settingsTab === 'audio' ? (
              <div
                id="dzikir-settings-panel-audio"
                role="tabpanel"
                aria-labelledby="dzikir-settings-tab-audio"
                className="mt-4 space-y-4"
              >
                <section>
                  <p className="mb-2 text-sm font-bold text-gray-800">Mode Mendengarkan</p>
                  <div role="radiogroup" aria-label="Mode mendengarkan" className="space-y-2">
                    {[
                      {
                        id: 'follow' as const,
                        label: 'Ikuti & Hitung',
                        description: 'Counter bertambah setelah satu putaran audio selesai.',
                      },
                      {
                        id: 'listen' as const,
                        label: 'Dengarkan Saja',
                        description: 'Pemutaran audio tidak mengubah counter.',
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={audioMode === opt.id}
                        onClick={() => changeAudioMode(opt.id)}
                        className="flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left"
                        style={
                          audioMode === opt.id
                            ? { borderColor: GOLD, backgroundColor: 'rgba(232,185,48,0.09)' }
                            : { borderColor: '#e5e7eb' }
                        }
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                          style={{ borderColor: audioMode === opt.id ? GOLD : '#9ca3af' }}
                        >
                          {audioMode === opt.id && (
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: NAVY }}
                            />
                          )}
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-gray-800">
                            {opt.label}
                          </span>
                          <span className="block text-xs text-gray-500">{opt.description}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="border-t border-gray-200 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-bold text-gray-800">Kecepatan Audio</p>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold"
                      style={{ backgroundColor: 'rgba(232,185,48,0.16)', color: '#795b08' }}
                    >
                      {audioSpeed}×
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {AUDIO_SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        aria-pressed={audioSpeed === sp}
                        onClick={() => changeAudioSpeed(sp)}
                        className="rounded-lg border py-2 text-sm font-bold"
                        style={
                          audioSpeed === sp
                            ? { backgroundColor: NAVY, color: '#fff', borderColor: GOLD }
                            : { borderColor: '#d1d5db', color: '#374151' }
                        }
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </section>

                <section className="border-t border-gray-200 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-bold text-gray-800">Volume</p>
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-700">
                      {Math.round(audioVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={audioVolume}
                    onChange={(e) => changeAudioVolume(Number(e.currentTarget.value))}
                    className="w-full"
                    style={{ accentColor: GOLD }}
                    aria-label="Atur volume audio"
                  />
                </section>

                <section className="border-t border-gray-200 pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                        <Download size={19} strokeWidth={1.75} />
                      </span>
                      <span>
                        <span className="block text-sm font-bold text-gray-800">Audio Offline</span>
                        <span className="block text-xs text-gray-500">
                          {downloadProgress
                            ? `Mengunduh ${downloadProgress.done}/${downloadProgress.total}`
                            : allAudioUrls.length
                              ? `${cachedCount}/${allAudioUrls.length} audio tersimpan`
                              : 'Tidak ada audio untuk halaman ini'}
                        </span>
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-pressed={allAudioUrls.length > 0 && cachedCount === allAudioUrls.length}
                      aria-label={
                        cachedCount === allAudioUrls.length
                          ? 'Hapus audio offline'
                          : 'Unduh audio offline'
                      }
                      disabled={!allAudioUrls.length || downloadingAll}
                      onClick={() => void handleToggleOfflineCache()}
                      className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white disabled:opacity-40"
                      style={{
                        backgroundColor:
                          allAudioUrls.length > 0 && cachedCount === allAudioUrls.length
                            ? GOLD
                            : NAVY,
                      }}
                    >
                      {downloadingAll ? (
                        <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                      ) : allAudioUrls.length > 0 && cachedCount === allAudioUrls.length ? (
                        <Check size={16} strokeWidth={2} />
                      ) : (
                        <Download size={16} strokeWidth={1.75} />
                      )}
                      {downloadingAll
                        ? ''
                        : allAudioUrls.length > 0 && cachedCount === allAudioUrls.length
                          ? 'Hapus'
                          : 'Unduh'}
                    </button>
                  </div>
                  {downloadProgress && (
                    <div
                      className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-200"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={downloadProgress.total}
                      aria-valuenow={downloadProgress.done}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${(downloadProgress.done / downloadProgress.total) * 100}%`,
                          backgroundColor: GOLD,
                        }}
                      />
                    </div>
                  )}
                </section>
              </div>
            ) : (
              <div
                id="dzikir-settings-panel-display"
                role="tabpanel"
                aria-labelledby="dzikir-settings-tab-display"
                className="mt-4"
              >
                <p className="text-sm font-bold text-gray-800">Jenis Font Arab</p>
                <div className="mt-2 grid grid-cols-1 gap-2">
                  {ARABIC_FONTS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={fontId === f.id}
                      onClick={() => updateFont(f.id, fontSize)}
                      className="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold"
                      style={
                        fontId === f.id
                          ? {
                              borderColor: GOLD,
                              backgroundColor: 'rgba(232,185,48,0.09)',
                              color: NAVY,
                            }
                          : { borderColor: '#e5e7eb', color: '#374151' }
                      }
                    >
                      <Type size={17} strokeWidth={1.75} /> {f.label}
                    </button>
                  ))}
                </div>

                <div
                  className="mt-4 rounded-xl p-3"
                  style={{ backgroundColor: 'rgba(30,58,95,0.06)' }}
                >
                  <div className="flex items-center justify-between text-sm font-bold text-gray-800">
                    <span>Ukuran Font Arab</span>
                    <span>{fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={48}
                    step={2}
                    value={fontSize}
                    onChange={(e) => updateFont(fontId, Number(e.currentTarget.value))}
                    className="mt-2 w-full"
                    style={{ accentColor: GOLD }}
                    aria-label="Ukuran font Arab"
                  />
                  <p
                    dir="rtl"
                    className="mt-2 truncate text-center text-gray-800"
                    style={{ fontFamily: fontCss, fontSize: Math.min(fontSize, 32) }}
                  >
                    بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                  </p>
                </div>

                <button
                  type="button"
                  onClick={toggleLatin}
                  className="mt-3 flex w-full items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-semibold text-gray-800">
                      Transliterasi Latin
                    </span>
                    <span className="text-xs text-gray-500">Panduan membaca dalam huruf Latin</span>
                  </span>
                  <ToggleSwitch on={showLatin} />
                </button>

                <button
                  type="button"
                  onClick={toggleFullTrans}
                  className="mt-2 flex w-full items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-semibold text-gray-800">
                      Terjemahan Lengkap
                    </span>
                    <span className="text-xs text-gray-500">
                      Tampilkan terjemahan tanpa pemotongan
                    </span>
                  </span>
                  <ToggleSwitch on={fullTrans} />
                </button>

                <button
                  type="button"
                  onClick={toggleCounter}
                  className="mt-2 flex w-full items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-semibold text-gray-800">Counter Dzikir</span>
                    <span className="text-xs text-gray-500">
                      Tampilkan atau sembunyikan penghitung
                    </span>
                  </span>
                  <ToggleSwitch on={showCounter} />
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-gray-200 pt-4">
              <button
                type="button"
                onClick={resetSettingsToDefault}
                className="flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold"
                style={{ borderColor: NAVY, color: NAVY }}
              >
                <RefreshCw size={16} strokeWidth={1.75} /> Reset
              </button>
              <button
                type="button"
                onClick={() => void copySettingsConfig()}
                className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white"
                style={{ backgroundColor: NAVY }}
              >
                <Copy size={16} strokeWidth={1.75} /> Salin Konfigurasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sequential Order Guard Dialog */}
      {seqGuard &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-center justify-center px-8">
            <button
              type="button"
              aria-label="Batal"
              className="sheet-backdrop absolute inset-0 bg-black/45"
              onClick={() => setSeqGuard(null)}
            />
            <div
              role="dialog"
              aria-label="Dzikir sebelumnya belum selesai"
              className="popup-in relative w-full max-w-[330px] rounded-3xl bg-white p-6 text-center shadow-xl"
            >
              <span
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'rgba(232,185,48,0.16)', color: '#9B7510' }}
              >
                <ArrowUpDown size={22} strokeWidth={1.75} />
              </span>
              <p className="mt-3 text-base font-bold" style={{ color: NAVY }}>
                {seqGuard.pending.length === 1
                  ? `Dzikir ke-${seqGuard.pending[0] + 1} belum selesai`
                  : `${seqGuard.pending.length} dzikir sebelumnya belum selesai`}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-gray-500">
                {seqGuard.pending.length > 1 &&
                  `Dzikir ke-${seqGuard.pending
                    .slice(0, 5)
                    .map((i) => i + 1)
                    .join(', ')}${seqGuard.pending.length > 5 ? ', …' : ''}. `}
                Dzikir ditandai berurutan agar tidak ada yang terlewat.
              </p>
              <button
                type="button"
                onClick={jumpToFirstPending}
                className="mt-5 w-full rounded-2xl py-3 text-sm font-bold text-white transition-transform active:scale-[0.98]"
                style={{ background: theme.headerGradient }}
              >
                Ke Dzikir {seqGuard.pending[0] + 1}
              </button>
              <button
                type="button"
                onClick={markAllUpToCurrent}
                className="mt-2 w-full rounded-2xl py-3 text-sm font-bold transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: 'rgba(232,185,48,0.16)',
                  color: '#9B7510',
                  border: '1px solid rgba(200,155,18,0.35)',
                }}
              >
                Sudah Saya Baca, Tandai Semua
              </button>
              <button
                type="button"
                onClick={() => setSeqGuard(null)}
                className="mt-2 w-full rounded-2xl py-2.5 text-sm font-semibold text-gray-400 active:bg-gray-50"
              >
                Batal
              </button>
            </div>
          </div>,
          document.body
        )}
    </PageShell>
  );
}
