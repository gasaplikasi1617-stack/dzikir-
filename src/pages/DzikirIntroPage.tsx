import {
  CalendarCheck,
  ChevronRight,
  Feather,
  Film,
  Flame,
  Loader2,
  MoonStar,
  Play,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import pagiBannerImg from '../assets/images/dzikir_pagi_mosque_1796382756885.jpg';
import petangBannerImg from '../assets/images/dzikir_petang_mosque_1796382757351.jpg';
import { MisykatIcon } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { DZIKIR_BENEFITS, DZIKIR_THEMES, GOLD, NAVY, getAudioUrl } from '../data/dzikirMeta';
import {
  getAudioState,
  pauseAudio,
  playQueue,
  playSingleAyah,
  resumeAudio,
  stopAudio,
  subscribeAudioState,
} from '../utils/audioPlayer';
import {
  getDzikirDailyLog,
  getDzikirStreak,
  hasResumedProgress,
  type DzikirKind,
} from '../utils/dzikirStorage';
import { getDzikirItems, subscribeDzikirTargets } from '../utils/dzikirTargets';
import {
  getYouTubeId,
  refreshYouTubeManifest,
  subscribeYouTubeManifest,
} from '../utils/misykatApi';
import { DzikirReaderPage } from './DzikirReaderPage';

const INTRO_AYAH_KEY = '30_17';

export function DzikirIntroPage({ variant }: { variant: DzikirKind }) {
  const routeLoc = useLocation();
  const isPagi = variant === 'pagi';
  const title = isPagi ? 'Dzikir Pagi' : 'Dzikir Petang';
  const [targetVersion, setTargetVersion] = useState(0);

  useEffect(() => subscribeDzikirTargets(() => setTargetVersion((v) => v + 1)), []);

  const items = useMemo(() => getDzikirItems(variant), [variant, targetVersion]);

  const autoStart = Boolean((routeLoc.state as { start?: boolean } | null)?.start);
  const [started, setStarted] = useState(autoStart);

  useEffect(() => {
    setStarted(autoStart);
  }, [variant, autoStart]);

  if (started) {
    return <DzikirReaderPage key={`${title}-${targetVersion}`} title={title} items={items} />;
  }

  return <DzikirCover variant={variant} items={items} onStart={() => setStarted(true)} />;
}

function DzikirCover({
  variant,
  items,
  onStart,
}: {
  variant: DzikirKind;
  items: ReturnType<typeof getDzikirItems>;
  onStart: () => void;
}) {
  const navigate = useNavigate();
  const isPagi = variant === 'pagi';
  const title = isPagi ? 'Dzikir Pagi' : 'Dzikir Petang';
  const resumed = hasResumedProgress(title);

  const [, setManifestTick] = useState(0);
  useEffect(() => {
    refreshYouTubeManifest();
    return subscribeYouTubeManifest(() => setManifestTick((t) => t + 1));
  }, []);

  const ytAvailableCount = items.filter((item) => Boolean(getYouTubeId(item.id))).length;
  const lastVideoId = localStorage.getItem(`dzikir_video_last:${variant}`);
  const lastVideoPos = items.findIndex((item) => item.id === lastVideoId) + 1;
  const streak = getDzikirStreak(getDzikirDailyLog()).current;

  const audioState = useSyncExternalStore(subscribeAudioState, getAudioState);
  const introUrl = getAudioUrl(isPagi ? 'pagi-intro' : 'petang-intro');
  const isIntroKey = (k: string) => k === INTRO_AYAH_KEY || (Boolean(introUrl) && k === introUrl);
  const isIntroCurrent = isIntroKey(audioState.currentKey);
  const isIntroPlaying = isIntroCurrent && audioState.playing;
  const isIntroLoading = isIntroCurrent && audioState.loading;

  const playIntroAudio = () => {
    const ayahTrack = { surah: 30, from: 17, to: 17, itemIndex: -1, repeat: 1 };
    if (introUrl) {
      void playQueue([{ url: introUrl, itemIndex: -1, repeat: 1 }, ayahTrack]);
    } else {
      void playSingleAyah(30, 17);
    }
  };

  useEffect(() => {
    playIntroAudio();
    return () => {
      if (isIntroKey(getAudioState().currentKey)) {
        stopAudio();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introUrl]);

  const theme = DZIKIR_THEMES[variant];

  return (
    <PageShell
      title={title}
      color={theme.primary}
      bgClass={isPagi ? 'bg-[#F5F8F9]' : 'bg-[#F4F6FA]'}
    >
      <div className="flex min-h-full flex-col items-center justify-between px-5 pt-3 text-center">
        <div
          className="relative w-full overflow-hidden rounded-2xl text-left text-white shadow-sm"
          style={{ backgroundColor: theme.primary }}
        >
          <img
            src={isPagi ? pagiBannerImg : petangBannerImg}
            alt={`Masjid ${title}`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-right"
          />
          <div
            className="absolute inset-0"
            style={{ background: theme.heroScrim }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, transparent 52%, rgba(8, 22, 36, 0.72) 100%)',
            }}
          />

          <div className="relative flex min-h-[196px] flex-col justify-between p-5">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
                {isPagi ? (
                  <Sun size={13} strokeWidth={1.75} />
                ) : (
                  <MoonStar size={13} strokeWidth={1.75} />
                )}
                <span>{theme.kicker}</span>
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white text-balance">
                {title}
              </h2>
              <p className="mt-1.5 max-w-[235px] text-xs leading-relaxed text-white/90">
                {theme.subtitle}
              </p>
            </div>

            <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold text-white/90">
              <span className="tabular-nums">{items.length} bacaan</span>
              {streak > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/45">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Flame size={13} strokeWidth={1.75} />
                    {streak} hari beruntun
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className="relative mt-4 w-full rounded-2xl p-5 text-white shadow-sm"
          style={{ background: theme.verseGradient }}
        >
          <button
            type="button"
            onClick={() => {
              if (isIntroLoading) return;
              navigator.vibrate?.(10);
              if (!isIntroCurrent) {
                playIntroAudio();
                return;
              }
              if (audioState.playing) pauseAudio();
              else void resumeAudio();
            }}
            aria-label={isIntroPlaying ? 'Bisukan ayat' : 'Putar ayat'}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90"
            style={{ backgroundColor: 'rgba(255,255,255,0.14)' }}
          >
            {isIntroLoading ? (
              <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
            ) : isIntroPlaying ? (
              <Volume2 size={18} strokeWidth={1.75} style={{ color: GOLD }} />
            ) : (
              <VolumeX size={18} strokeWidth={1.75} style={{ color: GOLD }} />
            )}
          </button>

          <p
            dir="rtl"
            className="pr-10 text-right text-xl leading-loose"
            style={{ fontFamily: "'Noto Naskh Arabic', serif" }}
          >
            فَسُبْحَانَ اللَّهِ حِينَ تُمْسُونَ وَحِينَ تُصْبِحُونَ
          </p>
          <p className="mt-3 text-left text-[13px] italic leading-relaxed text-white/85">
            &ldquo;Maka bertasbihlah kepada Allah di waktu kamu berada pada petang hari dan waktu
            kamu berada pada waktu subuh.&rdquo;
          </p>
          <p className="mt-1.5 text-left text-[11px] font-semibold" style={{ color: GOLD }}>
            QS. Ar-Rum: 17
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isIntroCurrent) stopAudio();
            navigate(`/dzikir/${variant}/video`);
          }}
          className="mt-4 flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm active:scale-[0.98]"
          style={{ transition: 'transform 150ms ease' }}
        >
          <span className="flex items-center gap-3">
            <Film size={22} strokeWidth={1.75} style={{ color: NAVY }} />
            <span>
              <span className="block text-sm font-bold" style={{ color: NAVY }}>
                Tonton Video Bacaan
              </span>
              <span className="block text-xs text-gray-500">
                {lastVideoPos > 1
                  ? `Lanjut episode ${lastVideoPos} · ${ytAvailableCount} dari ${items.length} tersedia`
                  : ytAvailableCount > 0
                    ? `${ytAvailableCount} dari ${items.length} episode, putar berurutan`
                    : 'Belajar bacaan lewat video'}
              </span>
            </span>
          </span>
          <span className="flex items-center gap-2">
            {ytAvailableCount < items.length && (
              <span
                className="rounded-lg px-2 py-1 text-[11px] font-bold"
                style={{ backgroundColor: `${GOLD}26`, color: NAVY }}
              >
                Menyusul
              </span>
            )}
            <ChevronRight size={19} strokeWidth={1.75} className="text-gray-300" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/tracker/dzikir')}
          className="mt-4 flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm active:scale-[0.98]"
          style={{ transition: 'transform 150ms ease' }}
        >
          <span className="flex items-center gap-3">
            <CalendarCheck size={22} strokeWidth={1.75} style={{ color: NAVY }} />
            <span>
              <span className="block text-sm font-bold" style={{ color: NAVY }}>
                Konsistensi Dzikir
              </span>
              <span className="block text-xs text-gray-500">Jaga rutinitas harianmu</span>
            </span>
          </span>
          <span className="flex items-center gap-2">
            <span
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold leading-tight"
              style={{ backgroundColor: `${GOLD}26`, color: NAVY }}
            >
              <Flame size={15} strokeWidth={1.75} style={{ color: '#F5862E' }} />
              {streak} hari
              <br />
              berturut-turut
            </span>
            <ChevronRight size={19} strokeWidth={1.75} className="text-gray-300" />
          </span>
        </button>

        <div className="mt-4 w-full rounded-2xl bg-white p-4 shadow-sm">
          <span className="flex items-center gap-2">
            <Feather size={17} strokeWidth={1.75} style={{ color: '#16A34A' }} />
            <span className="text-sm font-bold" style={{ color: NAVY }}>
              Manfaat {title}
            </span>
          </span>
          <div className="mt-3 grid grid-cols-4 gap-1">
            {DZIKIR_BENEFITS.map((b) => (
              <span key={b.label} className="flex flex-col items-center gap-1.5">
                <MisykatIcon name={b.icon} size={21} color={GOLD} />
                <span
                  className="text-center text-[11px] font-semibold leading-tight"
                  style={{ color: NAVY }}
                >
                  {b.label}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div
          className="sticky bottom-0 -mx-5 mt-6 w-[calc(100%+2.5rem)] px-5 pt-4"
          style={{
            background: 'linear-gradient(to top, #f9fafb 70%, rgba(249,250,251,0))',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(10);
              if (isIntroCurrent) stopAudio();
              onStart();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black shadow-lg transition-transform active:scale-[0.98]"
            style={{ backgroundColor: GOLD, color: theme.primary }}
          >
            <Play size={17} strokeWidth={1.75} />
            {resumed ? 'Lanjutkan' : 'Mulai'} {title}
          </button>
        </div>
      </div>
    </PageShell>
  );
}
