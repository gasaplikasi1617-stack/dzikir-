import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Film,
  ListVideo,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import type { DzikirKind } from '../utils/dzikirStorage';
import { getDzikirItems, subscribeDzikirTargets } from '../utils/dzikirTargets';
import {
  getYouTubeId,
  refreshYouTubeManifest,
  reportDzikirCompletion,
  subscribeYouTubeManifest,
} from '../utils/misykatApi';
import { toDateKey } from '../utils/prayerAndHijri';
import { flushVisitDurationNow, pulseActiveVisit } from '../utils/visitorAnalytics';

const AUTOPLAY_PREF_KEY = 'dzikir_video_autonext';
const LAST_VIDEO_KEY = (v: DzikirKind) => `dzikir_video_last:${v}`;
const WATCHED_KEY = (v: DzikirKind) => `dzikir_video_watched:${v}`;

function getWatchedIds(variant: DzikirKind): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(WATCHED_KEY(variant)) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function DzikirVideoPage({ variant }: { variant: DzikirKind }) {
  const navigate = useNavigate();
  const title = variant === 'pagi' ? 'Dzikir Pagi' : 'Dzikir Petang';
  const [targetVersion, setTargetVersion] = useState(0);
  useEffect(() => subscribeDzikirTargets(() => setTargetVersion((v) => v + 1)), []);
  const items = useMemo(() => getDzikirItems(variant), [variant, targetVersion]);

  const [, setManifestTick] = useState(0);
  useEffect(() => {
    refreshYouTubeManifest();
    return subscribeYouTubeManifest(() => setManifestTick((t) => t + 1));
  }, []);

  const episodes = items
    .map((item, idx) => ({ item, index: idx, yt: getYouTubeId(item.id) }))
    .filter((entry): entry is { item: (typeof items)[number]; index: number; yt: string } =>
      Boolean(entry.yt)
    );

  const totalEpisodes = episodes.length;
  const slideIndices = [...episodes.map((_, idx) => idx), totalEpisodes];

  const [currentSlide, setCurrentSlide] = useState(0);
  const [unlockedIframe, setUnlockedIframe] = useState(true);
  const [autoNext, setAutoNext] = useState(() => localStorage.getItem(AUTOPLAY_PREF_KEY) !== '0');
  const [watchedIds, setWatchedIds] = useState<string[]>(() => getWatchedIds(variant));
  const [playingState, setPlayingState] = useState<boolean | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showEpisodes, setShowEpisodes] = useState(false);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const iframeRefs = useRef<Array<HTMLIFrameElement | null>>([]);
  const restoredLastRef = useRef(false);

  const scrollToSlide = (idx: number, smooth = true) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTo({
      top: idx * scroller.clientHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  useEffect(() => {
    if (restoredLastRef.current || episodes.length === 0) return;
    restoredLastRef.current = true;
    const savedId = localStorage.getItem(LAST_VIDEO_KEY(variant));
    const found = episodes.findIndex((ep) => ep.item.id === savedId);
    if (found > 0) {
      scrollToSlide(found, false);
      setCurrentSlide(found);
    }
  }, [episodes.length, variant, episodes]);

  const onScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller || !scroller.clientHeight) return;
    const next = Math.round(scroller.scrollTop / scroller.clientHeight);
    if (next !== curSlideRef.current) setCurrentSlide(next);
  };

  useEffect(() => {
    setPlayingState(null);
    setCountdown(null);
    const ep = episodes[currentSlide];
    if (ep) localStorage.setItem(LAST_VIDEO_KEY(variant), ep.item.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSlide]);

  const markWatched = (id: string) => {
    setWatchedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      localStorage.setItem(WATCHED_KEY(variant), JSON.stringify(next));
      return next;
    });
  };

  const postYtCommand = (slideIdx: number, func: string) => {
    iframeRefs.current[slideIdx]?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      '*'
    );
  };

  const sendYtListening = (slideIdx: number) => {
    iframeRefs.current[slideIdx]?.contentWindow?.postMessage(
      JSON.stringify({ event: 'listening', id: slideIdx, channel: 'widget' }),
      '*'
    );
  };

  const autoNextRef = useRef(autoNext);
  const curSlideRef = useRef(currentSlide);
  const playingStateRef = useRef(playingState);
  const completedSlideRef = useRef(-1);
  const prevYtTimeRef = useRef(0);

  useEffect(() => {
    autoNextRef.current = autoNext;
  }, [autoNext]);

  useEffect(() => {
    playingStateRef.current = playingState;
  }, [playingState]);

  useEffect(() => {
    curSlideRef.current = currentSlide;
    completedSlideRef.current = -1;
    prevYtTimeRef.current = 0;
  }, [currentSlide]);

  useEffect(() => {
    const MIN_WATCH_MS = 60_000;
    const MIN_END_SLIDE_MS = 12_000;
    const todayKey = toDateKey(new Date());
    const storageKey = `dzikir_active_read_ms:${variant}:${todayKey}`;
    const viewStartedAtMs = Date.now();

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
      document.visibilityState === 'visible' || playingStateRef.current === true
        ? Date.now()
        : null;
    let reported = false;
    let lastInteractionAtMs = 0;

    const triggerCompleted = () => {
      if (reported) return;
      reported = true;
      void reportDzikirCompletion(variant, todayKey);
      flushVisitDurationNow();
    };

    const resumeIfActive = () => {
      if (
        visibleSince === null &&
        (document.visibilityState === 'visible' || playingStateRef.current === true)
      ) {
        visibleSince = Date.now();
      }
    };

    const checkAndReport = () => {
      resumeIfActive();
      const liveMs = visibleSince !== null ? Date.now() - visibleSince : 0;
      const totalMs = accumulatedMs + liveMs;
      writeStoredMs(totalMs);

      if (playingStateRef.current === true) {
        pulseActiveVisit(document.visibilityState === 'hidden' ? 5000 : 0);
      }

      const reachedEndSlide =
        totalEpisodes > 0 &&
        curSlideRef.current >= totalEpisodes &&
        Date.now() - viewStartedAtMs >= MIN_END_SLIDE_MS;

      if (!reported && (totalMs >= MIN_WATCH_MS || reachedEndSlide)) {
        triggerCompleted();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' || playingStateRef.current === true) {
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

    return () => {
      window.clearInterval(intervalId);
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
  }, [variant, totalEpisodes]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
      const slideIdx = curSlideRef.current;
      if (e.source !== iframeRefs.current[slideIdx]?.contentWindow) return;

      let data: { event?: string; info?: number | { playerState?: number; currentTime?: number } };
      try {
        data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }

      const infoObj = typeof data.info === 'object' && data.info ? data.info : undefined;
      const playerState =
        data.event === 'onStateChange'
          ? (data.info as number)
          : infoObj?.playerState;

      if (playerState === 1) {
        playingStateRef.current = true;
        setPlayingState(true);
      } else if (playerState === 2) {
        playingStateRef.current = false;
        setPlayingState(false);
      }

      const curTime = infoObj?.currentTime;
      const looped =
        typeof curTime === 'number' && prevYtTimeRef.current - curTime > 2 && curTime < 1.5;
      if (typeof curTime === 'number') prevYtTimeRef.current = curTime;

      if ((playerState === 0 || looped) && completedSlideRef.current !== slideIdx) {
        completedSlideRef.current = slideIdx;
        const ep = episodes[slideIdx];
        if (ep) markWatched(ep.item.id);
        if (autoNextRef.current) {
          postYtCommand(slideIdx, 'pauseVideo');
          setCountdown(3);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episodes.length]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      scrollToSlide(curSlideRef.current + 1);
      return;
    }
    const timer = window.setTimeout(
      () => setCountdown((c) => (c === null ? null : c - 1)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const togglePlayPauseOverlay = () => {
    if (countdown !== null) return;
    navigator.vibrate?.(8);
    postYtCommand(currentSlide, playingState ? 'pauseVideo' : 'playVideo');
    setPlayingState((s) => !s);
  };

  const toggleAutoNext = () => {
    const next = !autoNext;
    setAutoNext(next);
    localStorage.setItem(AUTOPLAY_PREF_KEY, next ? '1' : '0');
  };

  const jumpToReaderAt = (itemIdx: number) => {
    localStorage.setItem(`${title}_last_index`, String(itemIdx));
    navigate(`/dzikir/${variant}`, { replace: true, state: { start: true } });
  };

  const currentEp = episodes[currentSlide];
  const nextEp = episodes[currentSlide + 1];

  return (
    <div className="relative h-full overflow-hidden bg-black text-white">
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-contain"
        style={{ scrollbarWidth: 'none' }}
      >
        {slideIndices.map((slideIdx) => {
          if (slideIdx === totalEpisodes) {
            return (
              <section
                key="end"
                data-idx={slideIdx}
                className="flex h-full snap-start snap-always flex-col items-center justify-center px-8 text-center"
              >
                <Film size={44} strokeWidth={1.5} style={{ color: GOLD }} />
                <p className="mt-3 text-lg font-bold">
                  {episodes.length === 0 ? `Video ${title} menyusul` : 'Episode berikutnya menyusul'}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70">
                  {episodes.length} dari {items.length} bacaan sudah punya video. Episode baru akan
                  muncul otomatis di sini.
                </p>
                <button
                  type="button"
                  onClick={() => jumpToReaderAt(Number(localStorage.getItem(`${title}_last_index`) ?? 0))}
                  className="mt-6 flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-black active:scale-95"
                  style={{ backgroundColor: GOLD, color: NAVY }}
                >
                  <BookOpen size={17} strokeWidth={1.75} />
                  Baca & Hitung {title}
                </button>
                {episodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => scrollToSlide(0)}
                    className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-white/70"
                  >
                    <RotateCcw size={15} strokeWidth={1.75} />
                    Tonton dari episode 1
                  </button>
                )}
              </section>
            );
          }

          const ep = episodes[slideIdx];
          const isActiveSlide = slideIdx === currentSlide;

          return (
            <section key={ep.item.id} data-idx={slideIdx} className="relative h-full snap-start snap-always">
              {isActiveSlide && unlockedIframe ? (
                <iframe
                  ref={(el) => {
                    iframeRefs.current[slideIdx] = el;
                  }}
                  onLoad={() => sendYtListening(slideIdx)}
                  title={`Video ${ep.item.title}`}
                  src={`https://www.youtube-nocookie.com/embed/${ep.yt}?autoplay=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                  className="absolute inset-0 h-full w-full"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <button
                  type="button"
                  aria-label={`Putar episode ${ep.index + 1}: ${ep.item.title}`}
                  onClick={() => {
                    setUnlockedIframe(true);
                    if (!isActiveSlide) scrollToSlide(slideIdx);
                  }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <img
                    src={`https://i.ytimg.com/vi/${ep.yt}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover opacity-60"
                  />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-black/50">
                    <Play size={38} strokeWidth={1.75} />
                  </span>
                </button>
              )}

              {isActiveSlide && unlockedIframe && playingState !== null && (
                <button
                  type="button"
                  aria-label={playingState ? 'Jeda' : 'Putar'}
                  onClick={togglePlayPauseOverlay}
                  className="absolute inset-0 z-10 flex items-center justify-center"
                >
                  {!playingState && countdown === null && (
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-black/45">
                      <Play size={38} strokeWidth={1.75} />
                    </span>
                  )}
                </button>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-16">
                <div className="mr-16">
                  <p className="text-xs font-bold" style={{ color: GOLD }}>
                    Episode {ep.index + 1} · dibaca {ep.item.repeat}×
                  </p>
                  <p className="mt-0.5 text-lg font-black leading-tight">{ep.item.title}</p>
                  <button
                    type="button"
                    onClick={() => jumpToReaderAt(ep.index)}
                    className="pointer-events-auto mt-3 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black active:scale-95"
                    style={{ backgroundColor: GOLD, color: NAVY }}
                  >
                    <BookOpen size={15} strokeWidth={1.75} />
                    Baca & hitung bacaan ini
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Top Overlay Header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/70 to-transparent px-2 pb-6 pt-[calc(env(safe-area-inset-top,0px)+6px)]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Kembali"
            onClick={() => navigate(-1)}
            className="pointer-events-auto p-2"
          >
            <ArrowLeft size={21} strokeWidth={1.75} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="text-[11px] text-white/70">
              {currentEp
                ? `Episode ${currentEp.index + 1} dari ${items.length}`
                : `${episodes.length} dari ${items.length} episode tersedia`}
            </p>
          </div>
        </div>
        <div className="mx-2 mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${((currentEp ? currentEp.index + 1 : items.length) / items.length) * 100}%`,
              backgroundColor: GOLD,
            }}
          />
        </div>
      </div>

      {/* Right Side Action Rail */}
      {currentEp && (
        <div className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+150px)] right-2 z-30 flex flex-col items-center gap-4">
          <VideoActionButton
            Icon={ListVideo}
            label="Episode"
            onClick={() => setShowEpisodes(true)}
          />
          <VideoActionButton
            Icon={BookOpen}
            label="Baca"
            onClick={() => jumpToReaderAt(currentEp.index)}
          />
          <VideoActionButton
            Icon={autoNext ? Repeat : Repeat1}
            label={autoNext ? 'Lanjut' : 'Ulang'}
            active={autoNext}
            onClick={toggleAutoNext}
            ariaLabel={autoNext ? 'Matikan lanjut otomatis' : 'Nyalakan lanjut otomatis'}
          />
        </div>
      )}

      {/* Auto-Next Countdown Overlay */}
      {countdown !== null && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 px-8">
          <div
            className="w-full max-w-xs rounded-2xl p-5 text-center"
            style={{ backgroundColor: 'rgba(30,58,95,0.95)' }}
          >
            <p className="text-xs font-semibold text-white/70">
              {nextEp ? 'Episode berikutnya' : 'Episode terakhir yang tersedia'}
            </p>
            <p className="mt-1 text-base font-black">
              {nextEp ? `${nextEp.index + 1}. ${nextEp.item.title}` : 'Episode lain menyusul'}
            </p>
            <div
              className="mx-auto mt-4 flex h-14 w-14 items-center justify-center rounded-full border-4 text-2xl font-black"
              style={{ borderColor: GOLD, color: GOLD }}
            >
              {countdown}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setCountdown(null)}
                className="flex-1 rounded-xl bg-white/15 py-2.5 text-sm font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => setCountdown(0)}
                className="flex-1 rounded-xl py-2.5 text-sm font-black"
                style={{ backgroundColor: GOLD, color: NAVY }}
              >
                Putar sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Episode Picker Drawer */}
      {showEpisodes && (
        <div
          className="absolute inset-0 z-50 flex flex-col justify-end bg-black/60"
          onClick={() => setShowEpisodes(false)}
        >
          <div
            className="max-h-[70%] overflow-y-auto rounded-t-3xl bg-white px-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] pt-3 text-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />
            <div className="flex items-center justify-between">
              <p className="text-base font-black" style={{ color: NAVY }}>
                Episode {title}
              </p>
              <p className="text-xs text-gray-500">
                {episodes.length}/{items.length} tersedia
              </p>
            </div>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {items.map((item, idx) => {
                const epIdx = episodes.findIndex((ep) => ep.index === idx);
                const available = epIdx >= 0;
                const isCurrent = currentEp?.index === idx;
                const watched = watchedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!available}
                    aria-label={`Episode ${idx + 1}: ${item.title}${available ? '' : ', segera'}`}
                    onClick={() => {
                      setShowEpisodes(false);
                      setUnlockedIframe(true);
                      scrollToSlide(epIdx, false);
                    }}
                    className="relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-black active:scale-95"
                    style={
                      isCurrent
                        ? { backgroundColor: NAVY, color: GOLD }
                        : available
                          ? { backgroundColor: '#EEF2F7', color: NAVY }
                          : { backgroundColor: '#F5F5F5', color: '#BDBDBD' }
                    }
                  >
                    {idx + 1}
                    {!available && <span className="text-[9px] font-semibold">Segera</span>}
                    {watched && !isCurrent && (
                      <CheckCircle2
                        size={12}
                        strokeWidth={2}
                        className="absolute right-1 top-1"
                        style={{ color: GOLD }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-center text-xs text-gray-500">
              Episode bertanda &ldquo;Segera&rdquo; sedang disiapkan.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function VideoActionButton({
  Icon,
  label,
  onClick,
  active,
  ariaLabel,
}: {
  Icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      aria-pressed={active}
      className="flex flex-col items-center gap-1 active:scale-90"
    >
      <span
        className="flex h-11 w-11 items-center justify-center rounded-full"
        style={
          active
            ? { backgroundColor: GOLD, color: NAVY }
            : { backgroundColor: 'rgba(0,0,0,0.45)' }
        }
      >
        <Icon size={21} strokeWidth={1.75} />
      </span>
      <span className="text-[10px] font-semibold drop-shadow">{label}</span>
    </button>
  );
}
