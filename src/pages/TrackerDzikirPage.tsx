import {
  Ban,
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  HelpCircle,
  Landmark,
  Moon,
  MoonStar,
  Settings,
  Star,
  Sun,
  Timer,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdzanSettingsSheet } from '../components/AdzanSettingsSheet';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { MisykatIcon } from '../components/Icons';
import { KalenderPuasaSection } from '../components/KalenderPuasaSection';
import { MisiDzikirCard } from '../components/MisiDzikirCard';
import { PageShell, SegmentedTabs } from '../components/PageShell';
import { PWAInstallButton, PWAInstallSheet } from '../components/PWAInstallSheet';
import { CoachTour, TrackerFab, type CoachStep } from '../components/TrackerFab';
import { DZIKIR_PAGI, DZIKIR_PETANG } from '../data/dzikirData';
import { GOLD, NAVY } from '../data/dzikirMeta';
import {
  getChallengeDayIndex,
  getDurationStats,
  getDzikirChallenge,
  getDzikirDailyLog,
  getDzikirStreak,
  getLast7DaysState,
  getTypicalPaceSummary,
  markOutsideCompleted,
  showToast,
  syncTodayDzikirProgress,
  togglePastDateDzikir,
  type DzikirKind,
} from '../utils/dzikirStorage';
import { getDzikirItems, subscribeDzikirTargets } from '../utils/dzikirTargets';
import {
  fetchCommunityStats,
  getInitialCommunityStats,
  subscribeCommunityStats,
  type CommunityStats,
} from '../utils/misykatApi';
import {
  autoDetectGpsIfNeeded,
  detectGpsLocation,
  formatCityDisplayName,
  formatClock,
  formatCountdown,
  formatShortCityName,
  getAdzanSettings,
  getNextPrayerInfo,
  getPrayerTimes,
  getStoredLocation,
  subscribeAdzanSettings,
  subscribeLocationChange,
  toDateKey,
  type UserLocation,
} from '../utils/prayerAndHijri';
import { getCardinalLabel, getQiblaBearing } from '../utils/qibla';
import {
  getBookmarks,
  getLastRead,
  getQuranReminderSettings,
  subscribeQuranState,
} from '../utils/quranStorage';
import {
  formatWetonName,
  getJavaneseDateInfo,
  getNextWetonOccurrence,
  getWetonReminder,
  subscribeWetonReminder,
  type WetonReminderConfig,
} from '../utils/javaneseCalendar';
import { getDayFastingInfo, getNextSunnahFast } from '../utils/sunnahFasting';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const DAY_NAMES = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'];

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}d`;
}

function DurasiDzikirCard() {
  const [days, setDays] = useState(7);
  const stats = useMemo(() => getDurationStats(days), [days]);
  const rows = [
    { label: 'Pagi', icon: 'ri-sun-line', stat: stats.pagi },
    { label: 'Petang', icon: 'ri-moon-line', stat: stats.petang },
  ];

  return (
    <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <Timer size={19} strokeWidth={1.75} style={{ color: NAVY }} />
        <p className="flex-1 text-base font-bold" style={{ color: NAVY }}>
          Durasi Dzikir
        </p>
        {[7, 30].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className="rounded-full px-3 py-1.5 text-[11px] font-bold"
            style={
              days === d
                ? { backgroundColor: NAVY, color: '#fff' }
                : { backgroundColor: '#f3f4f6', color: '#6b7280' }
            }
          >
            {d} hari
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {rows.map(({ label, icon, stat }) => (
          <div key={label} className="rounded-xl p-3" style={{ backgroundColor: `${NAVY}0f` }}>
            <p className="flex items-center gap-1 text-xs font-semibold text-gray-600">
              <MisykatIcon name={icon} size={14} color={GOLD} /> {label}
            </p>
            {stat ? (
              <>
                <p className="mt-1 text-xl font-black tabular-nums" style={{ color: NAVY }}>
                  {formatDurationMs(stat.avg)}
                </p>
                <p className="text-[10px] text-gray-500">rata-rata · {stat.count} sesi</p>
                <p className="mt-1 text-[11px] font-semibold tabular-nums text-gray-600">
                  Tercepat {formatDurationMs(stat.best)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[11px] text-gray-400">Belum ada sesi tuntas</p>
            )}
          </div>
        ))}
      </div>

      <p className="mt-2 text-[10px] leading-relaxed text-gray-400">
        Waktu bersih: hanya dihitung saat halaman dzikir terbuka. Tercatat sejak fitur ini aktif.
      </p>
    </div>
  );
}

const COACH_STEPS: CoachStep[] = [
  {
    target: '[data-coach="dz-hero"]',
    title: 'Ringkasan Dzikir',
    text: 'Persentase dzikir pagi & petang hari ini, plus streak beruntunmu.',
  },
  {
    target: '[data-coach="dz-date"]',
    title: 'Lihat Hari Lain',
    text: 'Ketuk panah atau tanggal untuk meninjau riwayat dzikir di hari sebelumnya.',
  },
  {
    target: '[data-coach="dz-challenge"]',
    title: 'Misi Dzikir',
    text: 'Ikuti Misi Dzikir 7, 14, atau 30 hari — check-in otomatis setiap kali dzikir pagi dan petang selesai.',
  },
  {
    target: '[data-coach="dz-cards"]',
    title: 'Baca atau Tandai Selesai',
    text: 'Ketuk kartu untuk membaca dzikir, atau gunakan "Sudah baca di luar aplikasi" jika membaca lewat mushaf/hafalan.',
  },
  {
    target: '[data-coach="dz-tabs"]',
    title: 'Kalender Puasa',
    text: 'Tab Kalender Puasa menampilkan jadwal puasa sunnah, streak, dan riwayat dzikir setiap bulan.',
  },
];

export function TrackerDzikirPage({ initialTab = 0 }: { initialTab?: number }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const resolvedInitialTab = searchParams.get('tab') === 'kalender' ? 1 : initialTab;
  const [tab, setTab] = useState(resolvedInitialTab);
  const [pagiProgress, setPagiProgress] = useState(0);
  const [petangProgress, setPetangProgress] = useState(0);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [openWetonOnPicker, setOpenWetonOnPicker] = useState(false);
  const [wetonReminder, setWetonReminder] = useState<WetonReminderConfig | null>(() =>
    getWetonReminder()
  );
  const [locatingHeader, setLocatingHeader] = useState(false);
  const [showAdzanSettings, setShowAdzanSettings] = useState(false);
  const [showInstallSheet, setShowInstallSheet] = useState(false);
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [adzanSettings, setAdzanSettings] = useState(() => getAdzanSettings());
  const [nowTick, setNowTick] = useState(() => new Date());
  const [refreshTick, setRefreshTick] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'kalender') setTab(1);
    else if (initialTab === 1) setTab(1);
  }, [searchParams, initialTab]);

  const handleTabChange = (nextTab: number) => {
    setTab(nextTab);
    if (searchParams.get('tab')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('tab');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const isToday = toDateKey(selectedDate) === toDateKey(new Date());
  const selectedJawa = useMemo(() => getJavaneseDateInfo(selectedDate), [selectedDate]);

  const handlePastToggle = (kind: DzikirKind, done: boolean) => {
    togglePastDateDzikir(toDateKey(selectedDate), kind, done);
    navigator.vibrate?.(done ? [70, 60, 90] : 10);
    setRefreshTick((t) => t + 1);
  };

  useEffect(() => {
    const sync = () => {
      const { pagi, petang } = syncTodayDzikirProgress();
      setPagiProgress(pagi);
      setPetangProgress(petang);
    };
    sync();
    void autoDetectGpsIfNeeded();
    window.addEventListener('focus', sync);
    const uLoc = subscribeLocationChange(() => setLocation(getStoredLocation()));
    const uSet = subscribeAdzanSettings(() => setAdzanSettings(getAdzanSettings()));
    const uTargets = subscribeDzikirTargets(() => {
      sync();
      setRefreshTick((t) => t + 1);
    });
    const uQuran = subscribeQuranState(() => setRefreshTick((t) => t + 1));
    const uWeton = subscribeWetonReminder(() => setWetonReminder(getWetonReminder()));
    const clockTimer = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => {
      window.removeEventListener('focus', sync);
      uLoc();
      uSet();
      uTargets();
      uQuran();
      uWeton();
      window.clearInterval(clockTimer);
    };
  }, []);

  const shiftDate = (delta: number) => {
    setSelectedDate((cur) => {
      const next = new Date(cur);
      next.setDate(next.getDate() + delta);
      return next > new Date() ? cur : next;
    });
  };

  const progressForView = useMemo(() => {
    if (isToday) return { pagi: pagiProgress, petang: petangProgress };
    const key = toDateKey(selectedDate);
    try {
      const recap = JSON.parse(localStorage.getItem(`daily_recap:${key}`) ?? '{}');
      if (recap.dzikir) {
        return {
          pagi: recap.dzikir.pagiProgress ?? 0,
          petang: recap.dzikir.petangProgress ?? 0,
        };
      }
    } catch {
      // ignore
    }
    const entry = getDzikirDailyLog()[key];
    return { pagi: entry?.pagi ? 1 : 0, petang: entry?.petang ? 1 : 0 };
  }, [selectedDate, isToday, pagiProgress, petangProgress, refreshTick]);

  const cards = useMemo(() => {
    const times = getPrayerTimes(location.lat, location.lng, selectedDate, adzanSettings);
    return [
      {
        kind: 'pagi' as DzikirKind,
        title: 'Dzikir Pagi',
        window: `${formatClock(times.fajr)}–${formatClock(times.sunrise)}`,
        windowLabel: 'Subuh–terbit',
        start: times.fajr,
        end: times.sunrise,
        icon: 'ri-sun-line',
        progress: progressForView.pagi,
        total: DZIKIR_PAGI.length,
        to: '/dzikir/pagi',
      },
      {
        kind: 'petang' as DzikirKind,
        title: 'Dzikir Petang',
        window: `${formatClock(times.asr)}–${formatClock(times.maghrib)}`,
        windowLabel: 'Asar–maghrib',
        start: times.asr,
        end: times.maghrib,
        icon: 'ri-moon-clear-line',
        progress: progressForView.petang,
        total: DZIKIR_PETANG.length,
        to: '/dzikir/petang',
      },
    ];
  }, [selectedDate, progressForView, location, adzanSettings]);

  const nextPrayer = useMemo(
    () => getNextPrayerInfo(location, nowTick, adzanSettings),
    [location, nowTick, adzanSettings]
  );

  const totalPct = Math.round(((progressForView.pagi + progressForView.petang) / 2) * 100);

  const [community, setCommunity] = useState<CommunityStats>(() =>
    getInitialCommunityStats(toDateKey(new Date()))
  );
  useEffect(() => {
    if (!isToday) return;
    let active = true;
    const fetchNow = () => {
      fetchCommunityStats(toDateKey(new Date())).then((data) => {
        if (active && data) setCommunity(data);
      });
    };
    const loadIfVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchNow();
      }
    };
    fetchNow();
    const timer = window.setInterval(loadIfVisible, 60_000);
    window.addEventListener('focus', fetchNow);
    document.addEventListener('visibilitychange', loadIfVisible);
    const unsubCommunity = subscribeCommunityStats((stats) => {
      if (active) setCommunity(stats);
    });
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', fetchNow);
      document.removeEventListener('visibilitychange', loadIfVisible);
      unsubCommunity();
    };
  }, [isToday]);

  const showMisiCard = useMemo(() => {
    const c = getDzikirChallenge();
    return Boolean((c && getChallengeDayIndex(c) < c.duration) || c === null);
  }, [refreshTick, pagiProgress, petangProgress]);

  const streakStats = useMemo(() => {
    const log = getDzikirDailyLog();
    return { ...getDzikirStreak(log), days: getLast7DaysState(log) };
  }, [pagiProgress, petangProgress, refreshTick]);

  const [confirmOutside, setConfirmOutside] = useState<DzikirKind | null>(null);
  useEffect(() => {
    if (!confirmOutside) return;
    const t = window.setTimeout(() => setConfirmOutside(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmOutside]);

  const [confirmEarlyPractice, setConfirmEarlyPractice] = useState<DzikirKind | null>(null);
  useEffect(() => {
    if (!confirmEarlyPractice) return;
    const t = window.setTimeout(() => setConfirmEarlyPractice(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmEarlyPractice]);

  const handleOutsideClick = (kind: DzikirKind) => {
    if (confirmOutside !== kind) {
      navigator.vibrate?.(10);
      setConfirmOutside(kind);
      return;
    }
    setConfirmOutside(null);
    const { pagi, petang, challengeDay } = markOutsideCompleted(kind);
    setPagiProgress(pagi);
    setPetangProgress(petang);
    setRefreshTick((t) => t + 1);
    navigator.vibrate?.([70, 60, 90]);
    showToast(
      'Alhamdulillah',
      challengeDay
        ? `Dzikir ${kind} tercatat · hari ke-${challengeDay} misi selesai`
        : `Dzikir ${kind} hari ini tercatat selesai`,
      2500
    );
  };

  const streakReminder = (() => {
    if (!isToday || streakStats.current === 0) return null;
    const incomplete = cards.filter((c) => c.progress < 1);
    if (!incomplete.length) return null;
    const now = Date.now();
    const target = incomplete.find((c) => now <= c.end.getTime()) ?? incomplete[0];
    return `Lengkapi ${incomplete.length === 2 ? 'pagi & petang' : target.kind}${
      now <= target.end.getTime() && incomplete.length === 1
        ? ` sebelum ${formatClock(target.end)}`
        : ' hari ini'
    } — jaga ${streakStats.current} hari beruntun`;
  })();

  const todayFastingInfo = useMemo(() => getDayFastingInfo(new Date()), []);
  const upcomingSunnahFast = useMemo(() => getNextSunnahFast(new Date(), 'semua'), []);

  const fastBannerTarget = useMemo(() => {
    if (todayFastingInfo.isHaram || todayFastingInfo.isWajib) {
      return { info: todayFastingInfo, daysAhead: 0 };
    }
    return upcomingSunnahFast;
  }, [todayFastingInfo, upcomingSunnahFast]);

  const fastPrayerTimes = useMemo(() => {
    if (!fastBannerTarget) return null;
    const times = getPrayerTimes(
      location.lat,
      location.lng,
      fastBannerTarget.info.date,
      adzanSettings
    );
    const imsak = new Date(times.fajr.getTime() - 10 * 60_000);
    return { imsak, maghrib: times.maghrib };
  }, [fastBannerTarget, location, adzanSettings]);

  const todayKeyStr = toDateKey(nowTick);
  const nextWeton = useMemo(() => {
    if (!wetonReminder) return null;
    return getNextWetonOccurrence(wetonReminder.dayIndex, wetonReminder.pasaran, nowTick);
  }, [wetonReminder, todayKeyStr]);

  const wetonPrayerTimes = useMemo(() => {
    if (!nextWeton) return null;
    const times = getPrayerTimes(location.lat, location.lng, nextWeton.date, adzanSettings);
    return {
      imsak: new Date(times.fajr.getTime() - 10 * 60_000),
      maghrib: times.maghrib,
    };
  }, [nextWeton, location, adzanSettings]);

  useEffect(() => {
    if (!wetonReminder || !nextWeton) return;
    if (nextWeton.daysAhead > wetonReminder.notifyBeforeDays) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const flagKey = `dz_weton_notified_${todayKeyStr}`;
    try {
      if (localStorage.getItem(flagKey) === '1') return;
      const wetonLabel = formatWetonName(wetonReminder.dayIndex, wetonReminder.pasaran);
      const whenTxt =
        nextWeton.daysAhead === 0
          ? 'Hari Ini'
          : nextWeton.daysAhead === 1
            ? 'Besok'
            : `${nextWeton.daysAhead} hari lagi`;
      new Notification(`Pengingat Puasa Weton (${whenTxt})`, {
        body: `Hari kelahiran Anda: ${wetonLabel} (${nextWeton.info.formattedDate}).`,
        icon: '/pwa-192x192.png',
      });
      localStorage.setItem(flagKey, '1');
    } catch {
      // ignore notification errors
    }
  }, [wetonReminder, nextWeton, todayKeyStr]);

  return (
    <PageShell
      title="Pengingat Dzikir"
      color={NAVY}
      bgClass="bg-gray-100"
      hideBack
      leftAction={<PWAInstallButton onOpenMenu={() => setShowInstallSheet(true)} />}
      actions={
        <div className="flex items-center">
          <button
            type="button"
            disabled={locatingHeader}
            aria-label={`Lokasi GPS: ${formatCityDisplayName(location)}`}
            title={`Lokasi GPS: ${formatCityDisplayName(location)} (ketuk untuk segarkan)`}
            onClick={() => {
              if (locatingHeader) return;
              navigator.vibrate?.(8);
              setLocatingHeader(true);
              void detectGpsLocation()
                .then((next) => {
                  setLocation(next);
                  showToast('Lokasi GPS Aktif', `Kota terdeteksi: ${formatCityDisplayName(next)}.`, 2000);
                })
                .catch(() => {
                  showToast('Akses GPS Gagal', 'Aktifkan izin lokasi di browser untuk memperbarui kota.', 2400);
                })
                .finally(() => setLocatingHeader(false));
            }}
            className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white/90 active:bg-white/10 disabled:opacity-60"
          >
            <span className="block max-w-[78px] truncate whitespace-nowrap">
              {locatingHeader ? 'GPS…' : formatShortCityName(location)}
            </span>
          </button>
          <button
            type="button"
            aria-label="Panduan pengingat dzikir"
            title="Panduan"
            onClick={() => setTourOpen(true)}
            className="p-2 text-white/85 active:bg-white/10"
          >
            <HelpCircle size={18} strokeWidth={1.75} />
          </button>
        </div>
      }
    >
      <div className="flex min-h-full flex-col">
        <div data-coach="dz-tabs">
          <SegmentedTabs
            tabs={[
              { title: 'Harian', icon: 'ri-sun-line' },
              { title: 'Kalender Puasa', icon: 'ri-calendar-2-line' },
            ]}
            active={tab}
            onChange={handleTabChange}
          />
        </div>

        <div className="flex flex-1 flex-col p-4">
          {tab === 0 && (
            <>
              <div data-coach="dz-date" className="mb-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  className="flex min-h-[44px] w-11 items-center justify-center rounded-lg bg-white shadow-sm"
                  aria-label="Hari sebelumnya"
                >
                  <ChevronLeft size={20} strokeWidth={1.75} className="text-gray-700" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenWetonOnPicker(false);
                    setShowDatePicker(true);
                  }}
                  aria-label="Buka Kalender Jawa"
                  className="flex min-h-[44px] flex-1 items-center justify-between gap-2 rounded-lg bg-white px-3.5 shadow-sm active:scale-95"
                  style={{ transition: 'transform 150ms ease-in-out' }}
                >
                  <Calendar
                    size={17}
                    strokeWidth={1.75}
                    className="shrink-0 text-gray-700"
                  />
                  <span className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-gray-800">
                    {isToday
                      ? `HARI INI · ${selectedJawa.weton}`
                      : `${selectedJawa.weton}, ${selectedDate.toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}`}
                  </span>
                  <span
                    className="h-3 w-3 shrink-0 rounded-[4px] border"
                    style={{
                      backgroundColor: selectedJawa.theme.bg,
                      borderColor: selectedJawa.theme.accent,
                    }}
                    title={`Pasaran ${selectedJawa.pasaran}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  disabled={isToday}
                  className="flex min-h-[44px] w-11 items-center justify-center rounded-lg shadow-sm disabled:bg-gray-200"
                  style={{ backgroundColor: isToday ? undefined : '#fff' }}
                  aria-label="Hari berikutnya"
                >
                  <ChevronRight
                    size={20}
                    strokeWidth={1.75}
                    style={{ color: isToday ? '#9ca3af' : '#374151' }}
                  />
                </button>
              </div>

              <div
                data-coach="dz-hero"
                className="rounded-2xl p-4 text-white"
                style={{ background: `linear-gradient(135deg, ${NAVY}, #2E5580)` }}
              >
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-white/70">
                      Dzikir Pagi & Petang {isToday ? 'hari ini' : ''}
                    </p>
                    <p className="flex items-baseline gap-2">
                      <span className="text-3xl font-black leading-tight tabular-nums">{totalPct}%</span>
                      <span className="truncate text-[11px] text-white/70">
                        {FULL_DATE_FMT.format(selectedDate)}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-[11px] font-medium text-white/80 tabular-nums">
                      {selectedJawa.weton}
                      <span aria-hidden="true"> · </span>
                      {selectedJawa.formattedDate}
                      <span aria-hidden="true"> · </span>
                      Wuku {selectedJawa.wuku} (Neptu {selectedJawa.neptu})
                    </p>
                  </div>
                  {streakStats.current > 0 && (
                    <span
                      className="mb-1 flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: GOLD, color: NAVY, fontWeight: 700 }}
                    >
                      <Flame size={14} strokeWidth={1.75} />
                      {streakStats.current} hari beruntun
                    </span>
                  )}
                </div>

                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${totalPct}%`, backgroundColor: GOLD }}
                  />
                </div>

                {streakReminder && (
                  <p
                    className="mt-2 flex items-center gap-1.5 truncate rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: 'rgba(232,185,48,0.18)', color: GOLD }}
                  >
                    <Flame size={13} strokeWidth={1.75} className="shrink-0" />
                    <span className="truncate">{streakReminder}</span>
                  </p>
                )}
              </div>

              {isToday && (
                <div className="mt-3 space-y-2.5">
                  {/* Notifikasi Menuju Waktu Sholat */}
                  <div
                    className="flex items-center gap-2 rounded-2xl border bg-white p-3 shadow-sm"
                    style={{ borderColor: 'rgba(30,58,95,0.16)' }}
                  >
                    <button
                      type="button"
                      onClick={() => navigate('/jadwal-sholat')}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-80"
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: NAVY }}
                      >
                        <MisykatIcon name="ri-ancient-pavilion-line" size={20} color={GOLD} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-gray-400">
                          Menuju Waktu Sholat · {formatShortCityName(location)}
                        </span>
                        <span
                          className="block truncate text-sm font-black leading-tight"
                          style={{ color: NAVY }}
                        >
                          Sholat {nextPrayer.next.label}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] font-bold">
                          {adzanSettings.enabled ? (
                            <Bell size={13} strokeWidth={1.75} style={{ color: '#059669' }} />
                          ) : (
                            <BellOff size={13} strokeWidth={1.75} style={{ color: '#9ca3af' }} />
                          )}
                          <span style={{ color: adzanSettings.enabled ? '#059669' : '#6b7280' }}>
                            {adzanSettings.enabled ? 'Popup Adzan Aktif' : 'Popup Adzan Nonaktif'}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className="block text-base font-black leading-none tabular-nums"
                          style={{ color: NAVY }}
                        >
                          {formatClock(nextPrayer.next.time)}
                        </span>
                        <span
                          className="mt-1 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
                          style={{ backgroundColor: `${GOLD}2B`, color: '#92400E' }}
                        >
                          −{formatCountdown(nextPrayer.remainingMs)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Setting Adzan & Lokasi GPS"
                      title="Setting Adzan & Lokasi GPS"
                      onClick={() => setShowAdzanSettings(true)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 active:scale-95"
                    >
                      <Settings size={18} strokeWidth={1.75} style={{ color: NAVY }} />
                    </button>
                  </div>

                  {/* Akses Cepat Arah Kiblat & Masjid Terdekat */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate('/kiblat')}
                      className="flex items-center gap-2.5 rounded-2xl border bg-white p-3 text-left shadow-sm active:scale-[0.98]"
                      style={{ borderColor: 'rgba(5,150,105,0.22)' }}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: '#059669' }}
                      >
                        <Compass size={20} strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate text-xs font-black"
                          style={{ color: NAVY }}
                        >
                          Arah Kiblat
                        </span>
                        <span className="block truncate text-[11px] font-semibold tabular-nums text-emerald-700">
                          {(() => {
                            const deg = getQiblaBearing(location.lat, location.lng);
                            return `${deg.toFixed(0)}° ${getCardinalLabel(deg)}`;
                          })()}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('/masjid-terdekat')}
                      className="flex items-center gap-2.5 rounded-2xl border bg-white p-3 text-left shadow-sm active:scale-[0.98]"
                      style={{ borderColor: 'rgba(30,58,95,0.16)' }}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: NAVY, color: GOLD }}
                      >
                        <Landmark size={19} strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate text-xs font-black"
                          style={{ color: NAVY }}
                        >
                          Masjid Terdekat
                        </span>
                        <span className="block truncate text-[11px] font-semibold text-gray-500">
                          Peta &amp; Rute
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* Akses Cepat Baca Al-Qur'an, Bookmark & Pengingat Tilawah */}
                  {(() => {
                    const qLast = getLastRead();
                    const qBookmarks = getBookmarks().length;
                    const qReminder = getQuranReminderSettings();
                    return (
                      <div className="flex items-center gap-2 rounded-2xl border bg-white p-3 shadow-sm" style={{ borderColor: 'rgba(30,58,95,0.16)' }}>
                        <button
                          type="button"
                          onClick={() => navigate('/alquran')}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-80"
                        >
                          <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: '#059669', color: '#FFFFFF' }}
                          >
                            <MisykatIcon name="ri-book-open-line" size={21} color="#FFFFFF" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className="block truncate text-sm font-black leading-tight"
                              style={{ color: NAVY }}
                            >
                              {qLast
                                ? `Al-Qur’an · ${qLast.surahName}:${qLast.ayatNumber}`
                                : 'Baca Al-Qur’an'}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] font-semibold text-gray-500">
                              {qLast ? 'Lanjut terakhir dibaca' : '30 Juz & Terjemahan'}
                              <span aria-hidden="true"> · </span>
                              {qBookmarks} bookmark
                              {qReminder.enabled ? ` · Pengingat ${qReminder.time}` : ''}
                            </span>
                          </span>
                        </button>
                        {qLast ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/alquran/${qLast.surahNumber}?ayat=${qLast.ayatNumber}`)
                            }
                            className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-extrabold text-white active:scale-95"
                            style={{ backgroundColor: NAVY }}
                          >
                            Lanjut
                          </button>
                        ) : (
                          <ChevronRight size={19} strokeWidth={1.75} className="shrink-0 text-gray-400" />
                        )}
                      </div>
                    );
                  })()}

                  {/* Notifikasi Waktu Puasa Sunnah / Ramadhan / Haram */}
                  {fastBannerTarget && fastPrayerTimes && (
                    <button
                      type="button"
                      onClick={() => handleTabChange(1)}
                      className="flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm active:scale-[0.99]"
                      style={{
                        borderColor: `${fastBannerTarget.info.primaryColor ?? '#059669'}45`,
                      }}
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{
                          backgroundColor: fastBannerTarget.info.primaryColor ?? '#059669',
                        }}
                      >
                        {fastBannerTarget.info.isHaram ? (
                          <Ban size={19} strokeWidth={1.75} />
                        ) : (
                          <MoonStar size={19} strokeWidth={1.75} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide">
                          <span
                            style={{ color: fastBannerTarget.info.primaryColor ?? '#059669' }}
                          >
                            {fastBannerTarget.info.isHaram
                              ? 'Hari Terlarang Puasa'
                              : fastBannerTarget.daysAhead === 0
                                ? 'Jadwal Puasa Hari Ini'
                                : fastBannerTarget.daysAhead === 1
                                  ? 'Puasa Sunnah Besok'
                                  : `Puasa Sunnah · ${fastBannerTarget.daysAhead} Hari Lagi`}
                          </span>
                          <span className="text-gray-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="truncate font-semibold normal-case text-gray-500">
                            {fastBannerTarget.info.date.toLocaleDateString('id-ID', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        </span>
                        <span
                          className="block truncate text-sm font-black leading-tight"
                          style={{ color: NAVY }}
                        >
                          {fastBannerTarget.info.items.map((i) => i.name).join(' + ')}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-semibold tabular-nums text-gray-600">
                          {fastBannerTarget.info.isHaram ? (
                            <>
                              {fastBannerTarget.info.hijri.day}{' '}
                              {fastBannerTarget.info.hijri.monthName} · Ketuk lihat kalender
                            </>
                          ) : (
                            <>
                              Imsak{' '}
                              <b style={{ color: NAVY }}>{formatClock(fastPrayerTimes.imsak)}</b>
                              <span aria-hidden="true"> · </span>
                              Buka{' '}
                              <b style={{ color: '#059669' }}>
                                {formatClock(fastPrayerTimes.maghrib)}
                              </b>
                              <span aria-hidden="true"> · </span>
                              {fastBannerTarget.info.hijri.day}{' '}
                              {fastBannerTarget.info.hijri.monthName}
                            </>
                          )}
                        </span>
                      </span>
                      <ChevronRight size={19} strokeWidth={1.75} className="shrink-0 text-gray-400" />
                    </button>
                  )}

                  {/* Pengingat Puasa Weton (Hari Kelahiran Jawa, mis. Selasa Kliwon) */}
                  {wetonReminder && nextWeton ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenWetonOnPicker(true);
                        setShowDatePicker(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl border p-3 text-left shadow-sm transition-colors active:scale-[0.99]"
                      style={
                        nextWeton.daysAhead <= wetonReminder.notifyBeforeDays
                          ? { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' }
                          : { backgroundColor: '#FFFFFF', borderColor: nextWeton.info.theme.border }
                      }
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: nextWeton.info.theme.bg,
                          borderColor: nextWeton.info.theme.border,
                          color: nextWeton.info.theme.subtext,
                        }}
                      >
                        <Star
                          size={19}
                          strokeWidth={1.75}
                          className={
                            nextWeton.daysAhead <= wetonReminder.notifyBeforeDays
                              ? 'fill-amber-400 text-amber-600'
                              : undefined
                          }
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide">
                          <span
                            style={{
                              color:
                                nextWeton.daysAhead === 0
                                  ? '#B45309'
                                  : nextWeton.daysAhead <= wetonReminder.notifyBeforeDays
                                    ? '#D97706'
                                    : nextWeton.info.theme.subtext,
                            }}
                          >
                            {nextWeton.daysAhead === 0
                              ? 'Weton Hari Ini · Puasa Kelahiran'
                              : nextWeton.daysAhead === 1
                                ? 'Puasa Weton Besok'
                                : `Puasa Weton · ${nextWeton.daysAhead} Hari Lagi`}
                          </span>
                        </span>
                        <span
                          className="block truncate text-sm font-black leading-tight"
                          style={{ color: NAVY }}
                        >
                          {formatWetonName(wetonReminder.dayIndex, wetonReminder.pasaran)} · Neptu{' '}
                          {nextWeton.info.neptu}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-semibold tabular-nums text-gray-600">
                          {nextWeton.date.toLocaleDateString('id-ID', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                          })}
                          {wetonPrayerTimes && (
                            <>
                              <span aria-hidden="true"> · </span>
                              Imsak <b style={{ color: NAVY }}>{formatClock(wetonPrayerTimes.imsak)}</b>
                              <span aria-hidden="true"> · </span>
                              Buka{' '}
                              <b style={{ color: '#059669' }}>
                                {formatClock(wetonPrayerTimes.maghrib)}
                              </b>
                            </>
                          )}
                        </span>
                      </span>
                      <ChevronRight size={19} strokeWidth={1.75} className="shrink-0 text-gray-400" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenWetonOnPicker(true);
                        setShowDatePicker(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl border border-amber-200/80 bg-white p-3 text-left shadow-sm active:scale-[0.99]"
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600"
                      >
                        <Bell size={19} strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
                          Puasa Kelahiran (Selapan 35 Hari)
                        </span>
                        <span className="block truncate text-sm font-black leading-tight" style={{ color: NAVY }}>
                          Atur Pengingat Puasa Weton
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-medium text-gray-500">
                          Misal Selasa Kliwon · pengingat otomatis di Kalender Jawa
                        </span>
                      </span>
                      <ChevronRight size={19} strokeWidth={1.75} className="shrink-0 text-gray-400" />
                    </button>
                  )}
                </div>
              )}

              {isToday && community && (
                <div
                  data-coach="dz-community"
                  className="mt-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm"
                >
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    <Users size={12} strokeWidth={1.75} style={{ color: NAVY }} />
                    Seluruh pengguna hari ini
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(() => {
                      const activeWindow: DzikirKind =
                        Date.now() < cards[1].start.getTime() ? 'pagi' : 'petang';
                      const activeCount = community.activePagi + community.activePetang;
                      return [
                        {
                          kind: 'pagi' as DzikirKind,
                          label: 'Pagi',
                          icon: 'ri-sun-line',
                          done: community.pagiDone,
                          card: cards[0],
                        },
                        {
                          kind: 'petang' as DzikirKind,
                          label: 'Petang',
                          icon: 'ri-moon-line',
                          done: community.petangDone,
                          card: cards[1],
                        },
                      ].map((row) => {
                        const isLive = row.kind === activeWindow;
                        const isUpcomingPetang = !isLive && row.kind === 'petang';
                        return (
                          <div
                            key={row.label}
                            className="rounded-xl px-2.5 py-1.5"
                            style={{
                              backgroundColor: isLive ? '#EEF3F9' : '#F7F8FA',
                              color: NAVY,
                            }}
                          >
                            <p className="flex items-center gap-1 text-[10px] font-bold text-gray-500">
                              {row.kind === 'pagi' ? (
                                <Sun size={12} strokeWidth={1.75} style={{ color: '#C99A1E' }} />
                              ) : (
                                <Moon size={12} strokeWidth={1.75} style={{ color: '#C99A1E' }} />
                              )}
                              {row.label}
                              <span
                                className="ml-auto font-semibold"
                                style={{ color: isLive ? '#16A34A' : '#9CA3AF' }}
                              >
                                {isLive
                                  ? 'berlangsung'
                                  : isUpcomingPetang
                                    ? `mulai ${formatClock(row.card.start)}`
                                    : 'usai'}
                              </span>
                            </p>
                            <div className="mt-0.5 flex">
                              {isLive && (
                                <div className="flex-1">
                                  <p className="flex items-center gap-1 text-lg font-black leading-tight tabular-nums">
                                    {activeCount > 0 && (
                                      <span
                                        className="h-2 w-2 animate-pulse rounded-full"
                                        style={{ backgroundColor: '#22C55E' }}
                                      />
                                    )}
                                    {activeCount.toLocaleString('id-ID')}
                                  </p>
                                  <p className="text-[10px] text-gray-500">sedang</p>
                                </div>
                              )}
                              <div
                                className={
                                  isLive ? 'flex-1 border-l border-gray-200 pl-2' : 'flex-1'
                                }
                              >
                                <p
                                  className="text-lg font-black leading-tight tabular-nums"
                                  style={{ opacity: isUpcomingPetang && !row.done ? 0.45 : 1 }}
                                >
                                  {row.done.toLocaleString('id-ID')}
                                </p>
                                <p className="text-[10px] text-gray-500">selesai</p>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              <div
                data-coach="dz-cards"
                className="mt-3 grid min-h-[150px] flex-1 grid-cols-2 gap-3"
              >
                {cards.map((card) => {
                  const pct = Math.round(card.progress * 100);
                  const done = card.progress >= 1;
                  const readCount = Math.round(card.progress * card.total);
                  const now = Date.now();
                  const statusBadge = isToday
                    ? done
                      ? { t: 'Selesai', bg: `${GOLD}26`, fg: '#9B7510' }
                      : now < card.start.getTime()
                        ? { t: 'Belum waktunya', bg: '#f3f4f6', fg: '#6b7280' }
                        : now <= card.end.getTime()
                          ? { t: 'Waktunya sekarang', bg: '#DCFCE7', fg: '#16A34A' }
                          : { t: 'Waktu terlewat', bg: '#f3f4f6', fg: '#6b7280' }
                    : null;

                  const circumference = 2 * Math.PI * 38;
                  const list = getDzikirItems(card.kind);
                  const nextIdx =
                    isToday && pct > 0 && !done
                      ? list.findIndex(
                          (item, idx) =>
                            Number(localStorage.getItem(`${card.title}_progress_${idx}`) ?? 0) <
                            item.repeat
                        )
                      : -1;
                  const typical = getTypicalPaceSummary(card.kind);
                  const helperText =
                    nextIdx >= 0
                      ? `Lanjut ke ${nextIdx + 1}. ${list[nextIdx].title}`
                      : typical
                        ? [
                            typical.avgMinuteOfDay !== null &&
                              `Biasanya selesai ${String(
                                Math.floor(typical.avgMinuteOfDay / 60)
                              ).padStart(2, '0')}:${String(typical.avgMinuteOfDay % 60).padStart(
                                2,
                                '0'
                              )}`,
                            `±${Math.max(1, Math.round(typical.avgNet / 60000))} mnt`,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : '';

                  const isEarly = isToday && !done && now < card.start.getTime();
                  const isMissed = isToday && !done && now > card.end.getTime();
                  const isEarlyConfirm = confirmEarlyPractice === card.kind;

                  const onCardClick = () => {
                    if (!isToday) {
                      handlePastToggle(card.kind, !done);
                      return;
                    }
                    if (isEarly && !isEarlyConfirm) {
                      navigator.vibrate?.(10);
                      setConfirmEarlyPractice(card.kind);
                      return;
                    }
                    setConfirmEarlyPractice(null);
                    navigate(card.to);
                  };

                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={onCardClick}
                      className="flex flex-col items-center justify-between rounded-2xl bg-white px-4 pb-3 pt-4 text-center shadow-sm active:scale-[0.98]"
                      style={{
                        border: done ? `1.5px solid ${GOLD}` : '1px solid #e5e7eb',
                        transition: 'transform 120ms',
                      }}
                    >
                      <span className="flex w-full items-center gap-2 text-left">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: done ? GOLD : `${NAVY}14` }}
                        >
                          <MisykatIcon
                            name={done ? 'ri-checkbox-circle-fill' : card.icon}
                            size={20}
                            color={done ? '#fff' : NAVY}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold" style={{ color: NAVY }}>
                            {card.title}
                          </span>
                          <span className="block truncate text-[10px] leading-tight text-gray-400">
                            {card.windowLabel}
                          </span>
                          <span className="block truncate text-[11px] font-semibold leading-tight tabular-nums text-gray-500">
                            {card.window}
                          </span>
                        </span>
                      </span>

                      <span
                        className="relative my-1 flex min-h-[52px] w-full flex-1 items-center justify-center [@media(max-height:860px)]:min-h-[100px]"
                        style={{ opacity: isEarly ? 0.5 : 1 }}
                      >
                        <svg
                          viewBox="0 0 96 96"
                          className="absolute inset-0 m-auto h-full max-h-[120px] w-full"
                          aria-hidden
                        >
                          <circle
                            cx="48"
                            cy="48"
                            r={38}
                            fill="none"
                            stroke="#e5e7eb"
                            strokeWidth="8"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r={38}
                            fill="none"
                            stroke={done ? GOLD : NAVY}
                            strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={circumference * (1 - card.progress)}
                            transform="rotate(-90 48 48)"
                            style={{ transition: 'stroke-dashoffset 600ms ease' }}
                          />
                        </svg>
                        <span className="absolute inset-0 flex flex-col items-center justify-center">
                          <span
                            className="text-xl font-black leading-none"
                            style={{ color: done ? '#9B7510' : NAVY }}
                          >
                            {pct}%
                          </span>
                          <span className="mt-0.5 text-[10px] text-gray-400">
                            {readCount}/{card.total} bacaan
                          </span>
                        </span>
                      </span>

                      <div
                        className={`flex w-full flex-col items-center justify-end ${
                          isToday ? 'h-[102px]' : ''
                        }`}
                      >
                        {statusBadge && (
                          <span
                            className="mb-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                            style={{ backgroundColor: statusBadge.bg, color: statusBadge.fg }}
                          >
                            {statusBadge.t}
                          </span>
                        )}
                        {isToday && (
                          <span
                            className="mb-1.5 line-clamp-1 min-h-[15px] w-full text-[10px] font-semibold"
                            style={{
                              color: isEarlyConfirm
                                ? '#B45309'
                                : nextIdx >= 0
                                  ? NAVY
                                  : '#6b7280',
                            }}
                          >
                            {isEarlyConfirm
                              ? 'Ketuk lagi untuk latihan'
                              : isEarly
                                ? `Waktunya ${formatClock(card.start)}–${formatClock(card.end)}`
                                : helperText}
                          </span>
                        )}
                        <span
                          className="flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-bold"
                          style={
                            done || (isEarly && !isEarlyConfirm)
                              ? { backgroundColor: `${NAVY}0f`, color: NAVY }
                              : { backgroundColor: NAVY, color: '#fff' }
                          }
                        >
                          {isEarly && !isEarlyConfirm && (
                            <Clock size={13} strokeWidth={1.75} />
                          )}
                          {isToday
                            ? done
                              ? 'Tinjau'
                              : isEarly
                                ? isEarlyConfirm
                                  ? 'Buka latihan'
                                  : `Mulai ${formatClock(card.start)}`
                                : pct > 0
                                  ? 'Lanjutkan'
                                  : isMissed
                                    ? 'Baca susulan'
                                    : 'Mulai'
                            : done
                              ? 'Batalkan'
                              : 'Tandai selesai'}
                          {!(isEarly && !isEarlyConfirm) && (
                            <ChevronRight size={15} strokeWidth={1.75} />
                          )}
                        </span>

                        {isToday && !done && !isEarly && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOutsideClick(card.kind);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleOutsideClick(card.kind);
                              }
                            }}
                            className="mt-1 w-full cursor-pointer py-0.5 text-[10px] font-semibold underline-offset-2"
                            style={{
                              color: confirmOutside === card.kind ? '#B45309' : '#6b7280',
                            }}
                          >
                            {confirmOutside === card.kind
                              ? 'Ketuk lagi untuk menandai selesai'
                              : 'Sudah baca di luar aplikasi'}
                          </span>
                        )}
                        {isToday && (done || isEarly) && (
                          <span aria-hidden className="mt-1 block py-0.5 text-[10px]">
                            &nbsp;
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                className={`mt-3 rounded-2xl bg-white px-4 py-2.5 shadow-sm ${
                  isToday && (showMisiCard || Boolean(streakReminder))
                    ? 'hidden'
                    : '[@media(max-height:800px)]:hidden'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold" style={{ color: NAVY }}>
                    7 hari terakhir
                  </p>
                  <p className="text-[10px] text-gray-400">
                    Terpanjang <b style={{ color: NAVY }}>{streakStats.longest}</b> hari
                  </p>
                </div>
                <div className="mt-2 flex gap-1.5">
                  {streakStats.days.map(({ date, state }) => (
                    <div key={date.toISOString()} className="flex flex-1 flex-col items-center">
                      <span
                        className="flex h-7 w-full items-center justify-center rounded-md"
                        style={{
                          backgroundColor:
                            state === 'full' ? NAVY : state === 'half' ? GOLD : '#e5e7eb',
                        }}
                      >
                        {state === 'full' && (
                          <CheckCheck size={13} strokeWidth={1.75} className="text-white" />
                        )}
                        {state === 'half' && (
                          <Check size={13} strokeWidth={2} style={{ color: NAVY }} />
                        )}
                      </span>
                      <span
                        className="mt-0.5 text-[9px] font-bold"
                        style={{ color: date.getDay() === 0 ? '#FF1E1E' : '#9ca3af' }}
                      >
                        {DAY_NAMES[date.getDay()]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {isToday && showMisiCard && (
                <div data-coach="dz-challenge" className="mt-3">
                  <MisiDzikirCard
                    title="Misi Dzikir"
                    note="Check-in otomatis saat dzikir pagi & petang hari itu tuntas."
                    refreshKey={`${pagiProgress}-${petangProgress}-${refreshTick}`}
                  />
                </div>
              )}

              {!isToday && (
                <p className="mt-3 rounded-xl bg-white p-3 text-[11px] leading-relaxed text-gray-500 shadow-sm">
                  Lupa mencatat? Ketuk kartu untuk menandai selesai (atau membatalkan) pada tanggal
                  ini — kalender dan streak ikut terkoreksi.
                </p>
              )}
            </>
          )}

          {tab === 1 && (
            <>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <Flame size={19} strokeWidth={1.75} style={{ color: '#F97316' }} />
                  <p className="text-base font-bold" style={{ color: NAVY }}>
                    Statistik Dzikir
                  </p>
                </div>

                <div className="mt-3 flex">
                  {[
                    { label: 'Streak Aktif', value: streakStats.current, color: '#F97316' },
                    { label: 'Terpanjang', value: streakStats.longest, color: GOLD },
                    { label: 'Total Hari', value: streakStats.totalDays, color: NAVY },
                  ].map((s, idx) => (
                    <div
                      key={s.label}
                      className="flex flex-1 flex-col items-center"
                      style={{ borderLeft: idx > 0 ? '1px solid #e5e7eb' : undefined }}
                    >
                      <p className="text-2xl font-black leading-none" style={{ color: s.color }}>
                        {s.value}
                      </p>
                      <p className="text-[10px] text-gray-400">hari</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-gray-600">{s.label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex">
                  {streakStats.days.map(({ date, state }) => {
                    const isSunday = date.getDay() === 0;
                    return (
                      <div key={date.toISOString()} className="flex flex-1 flex-col items-center">
                        <span
                          className="text-[10px] font-bold"
                          style={{ color: isSunday ? '#FF1E1E' : '#6b7280' }}
                        >
                          {DAY_NAMES[date.getDay()]}
                        </span>
                        <span
                          className="mt-1 flex h-8 w-[calc(100%-6px)] items-center justify-center rounded-md"
                          style={{
                            backgroundColor:
                              state === 'full' ? NAVY : state === 'half' ? GOLD : '#e5e7eb',
                          }}
                        >
                          {state === 'full' && (
                            <CheckCheck size={14} strokeWidth={1.75} className="text-white" />
                          )}
                          {state === 'half' && (
                            <Check size={14} strokeWidth={2} style={{ color: NAVY }} />
                          )}
                        </span>
                        <span
                          className="mt-0.5 text-[9px] font-bold"
                          style={{ color: isSunday ? '#FF1E1E' : '#9ca3af' }}
                        >
                          {date.getDate()}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-center gap-3 text-[10px] text-gray-500">
                  <span className="flex items-center gap-1">
                    <span className="h-3 w-3 rounded" style={{ backgroundColor: NAVY }} /> Pagi+Petang
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-3 w-3 rounded" style={{ backgroundColor: GOLD }} /> Salah satu
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-3 w-3 rounded bg-gray-200" /> Belum
                  </span>
                </div>
              </div>

              <DurasiDzikirCard />

              <KalenderPuasaSection
                location={location}
                adzanSettings={adzanSettings}
                pagiProgress={pagiProgress}
                petangProgress={petangProgress}
                refreshTick={refreshTick}
              />
            </>
          )}

          <div className="h-12 shrink-0" />
        </div>
      </div>

      {showDatePicker && (
        <DatePickerSheet
          selected={selectedDate}
          subtitle="Kalender Jawa"
          initialOpenWeton={openWetonOnPicker}
          onClose={() => {
            setShowDatePicker(false);
            setOpenWetonOnPicker(false);
          }}
          onApply={(d) => {
            setSelectedDate(d);
            setShowDatePicker(false);
            setOpenWetonOnPicker(false);
          }}
        />
      )}

      <TrackerFab current="dzikir" />
      <AdzanSettingsSheet open={showAdzanSettings} onClose={() => setShowAdzanSettings(false)} />
      <PWAInstallSheet open={showInstallSheet} onClose={() => setShowInstallSheet(false)} />
      <CoachTour
        id="tour:dzikir"
        steps={COACH_STEPS}
        forceOpen={tourOpen}
        onClose={() => setTourOpen(false)}
      />
    </PageShell>
  );
}
