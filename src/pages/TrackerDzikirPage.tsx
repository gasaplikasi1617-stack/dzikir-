import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AdzanSettingsSheet } from '../components/AdzanSettingsSheet';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { MisykatIcon } from '../components/Icons';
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
import { fetchCommunityStats, type CommunityStats } from '../utils/misykatApi';
import {
  INDONESIAN_CITIES,
  detectGpsLocation,
  formatClock,
  formatCountdown,
  getAdzanSettings,
  getNextPrayerInfo,
  getPrayerTimes,
  getStoredLocation,
  saveLocation,
  subscribeAdzanSettings,
  subscribeLocationChange,
  toDateKey,
  type UserLocation,
} from '../utils/prayerAndHijri';
import { useSheetDrag } from '../utils/sheetDrag';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const DAY_NAMES = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'];

const CITIES: UserLocation[] = [
  { name: 'Jakarta', lat: -6.2088, lng: 106.8456 },
  { name: 'Bandung', lat: -6.9175, lng: 107.6191 },
  { name: 'Surabaya', lat: -7.2575, lng: 112.7521 },
  { name: 'Yogyakarta', lat: -7.7956, lng: 110.3695 },
  { name: 'Semarang', lat: -6.9667, lng: 110.4167 },
  { name: 'Medan', lat: 3.5952, lng: 98.6722 },
  { name: 'Makassar', lat: -5.1477, lng: 119.4327 },
  { name: 'Denpasar', lat: -8.6705, lng: 115.2126 },
];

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
        <i className="ri-timer-line" style={{ fontSize: 20, color: NAVY }} />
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
              <i className={icon} style={{ fontSize: 14, color: GOLD }} /> {label}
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
    title: 'Kalender Dzikir',
    text: 'Tab Kalender menampilkan streak, heatmap, dan riwayat hari lengkap/sebagian setiap bulan.',
  },
];

export function TrackerDzikirPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState(0);
  const [pagiProgress, setPagiProgress] = useState(0);
  const [petangProgress, setPetangProgress] = useState(0);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showAdzanSettings, setShowAdzanSettings] = useState(false);
  const [showInstallSheet, setShowInstallSheet] = useState(false);
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [adzanSettings, setAdzanSettings] = useState(() => getAdzanSettings());
  const [nowTick, setNowTick] = useState(() => new Date());
  const [refreshTick, setRefreshTick] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);

  const isToday = toDateKey(selectedDate) === toDateKey(new Date());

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
    window.addEventListener('focus', sync);
    const uLoc = subscribeLocationChange(() => setLocation(getStoredLocation()));
    const uSet = subscribeAdzanSettings(() => setAdzanSettings(getAdzanSettings()));
    const clockTimer = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => {
      window.removeEventListener('focus', sync);
      uLoc();
      uSet();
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

  const [community, setCommunity] = useState<CommunityStats | null>(null);
  useEffect(() => {
    if (!isToday) return;
    let active = true;
    const load = () => {
      if (document.visibilityState === 'visible') {
        fetchCommunityStats().then((data) => {
          if (active && data) setCommunity(data);
        });
      }
    };
    load();
    const timer = window.setInterval(load, 60000);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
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

  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const calData = useMemo(() => {
    const log = getDzikirDailyLog();
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (calMonth.getDay() + 6) % 7;
    const now = new Date();
    const todayKey = toDateKey(now);
    let full = 0;
    let half = 0;
    const cells: Array<{
      day: number;
      state: 'full' | 'half' | 'none';
      isToday: boolean;
      future: boolean;
    }> = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(year, month, day);
      const key = toDateKey(cellDate);
      const entry = log[key];
      const state: 'full' | 'half' | 'none' =
        entry?.pagi && entry?.petang ? 'full' : entry?.pagi || entry?.petang ? 'half' : 'none';
      if (state === 'full') full++;
      else if (state === 'half') half++;
      cells.push({
        day,
        state,
        isToday: key === todayKey,
        future: cellDate.getTime() > now.getTime(),
      });
    }

    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
    return { offset, cells, full, half, isCurrentMonth };
  }, [calMonth, pagiProgress, petangProgress, refreshTick]);

  const shiftCalMonth = (delta: number) => {
    setCalMonth((cur) => new Date(cur.getFullYear(), cur.getMonth() + delta, 1));
  };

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
            aria-label={`Lokasi waktu shalat: ${location.name}`}
            title={`Lokasi: ${location.name}`}
            onClick={() => setShowLocationPicker(true)}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white/85 active:bg-white/10"
          >
            <i className="ri-map-pin-line" style={{ fontSize: 15, color: GOLD }} />
            <span className="max-w-[64px] truncate">{location.name}</span>
          </button>
          <button
            type="button"
            aria-label="Panduan pengingat dzikir"
            title="Panduan"
            onClick={() => setTourOpen(true)}
            className="p-2 text-white/85 active:bg-white/10"
          >
            <i className="ri-question-line" style={{ fontSize: 18 }} />
          </button>
        </div>
      }
    >
      <div className="flex min-h-full flex-col">
        <div data-coach="dz-tabs">
          <SegmentedTabs
            tabs={[
              { title: 'Harian', icon: 'ri-sun-line' },
              { title: 'Kalender', icon: 'ri-calendar-2-line' },
            ]}
            active={tab}
            onChange={setTab}
          />
        </div>

        <div className="flex flex-1 flex-col p-4">
          {tab === 0 && (
            <>
              <div data-coach="dz-date" className="mb-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-white shadow-sm"
                  aria-label="Hari sebelumnya"
                >
                  <i className="ri-arrow-left-s-line text-gray-700" style={{ fontSize: 22 }} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowDatePicker(true)}
                  className="relative flex h-10 flex-1 items-center justify-center rounded-lg bg-white px-4 shadow-sm active:scale-95"
                  style={{ transition: 'transform 150ms ease-in-out' }}
                >
                  <i
                    className="ri-calendar-line absolute left-4 text-gray-700"
                    style={{ fontSize: 18 }}
                  />
                  <span className="text-sm font-semibold text-gray-800">
                    {isToday ? 'HARI INI' : FULL_DATE_FMT.format(selectedDate)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  disabled={isToday}
                  className="flex h-10 w-10 items-center justify-center rounded-lg shadow-sm disabled:bg-gray-200"
                  style={{ backgroundColor: isToday ? undefined : '#fff' }}
                  aria-label="Hari berikutnya"
                >
                  <i
                    className="ri-arrow-right-s-line"
                    style={{ fontSize: 22, color: isToday ? '#9ca3af' : '#374151' }}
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
                      <span className="text-3xl font-black leading-tight">{totalPct}%</span>
                      <span className="truncate text-[11px] text-white/60">
                        {FULL_DATE_FMT.format(selectedDate)}
                      </span>
                    </p>
                  </div>
                  {streakStats.current > 0 && (
                    <span
                      className="mb-1 flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: GOLD, color: NAVY, fontWeight: 700 }}
                    >
                      <i className="ri-fire-fill" />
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
                    <i className="ri-fire-line shrink-0" style={{ fontSize: 13 }} />
                    <span className="truncate">{streakReminder}</span>
                  </p>
                )}
              </div>

              {isToday && (
                <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => navigate('/jadwal-sholat')}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left active:opacity-80"
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${NAVY}12` }}
                    >
                      <MisykatIcon name="ri-ancient-pavilion-line" size={18} color={NAVY} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: NAVY }}>
                        <span>Menuju {nextPrayer.next.label}</span>
                        <span className="tabular-nums" style={{ color: '#9B7510' }}>
                          {formatClock(nextPrayer.next.time)}
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums text-gray-400">
                          (−{formatCountdown(nextPrayer.remainingMs)})
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-gray-500">
                        <i
                          className={
                            adzanSettings.enabled
                              ? 'ri-notification-3-fill'
                              : 'ri-notification-off-line'
                          }
                          style={{ color: adzanSettings.enabled ? '#16A34A' : '#9ca3af' }}
                        />
                        <span className="truncate">
                          {adzanSettings.enabled ? 'Adzan aktif' : 'Adzan nonaktif'} · {location.name}
                        </span>
                      </span>
                    </span>
                    <i className="ri-arrow-right-s-line shrink-0 text-gray-400" style={{ fontSize: 18 }} />
                  </button>
                  <button
                    type="button"
                    aria-label="Setting Adzan & Lokasi GPS"
                    title="Setting Adzan & Lokasi GPS"
                    onClick={() => setShowAdzanSettings(true)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 active:scale-95"
                  >
                    <i className="ri-settings-3-line" style={{ fontSize: 16, color: NAVY }} />
                  </button>
                </div>
              )}

              {isToday && community && (
                <div
                  data-coach="dz-community"
                  className="mt-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm"
                >
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    <i className="ri-group-line" style={{ fontSize: 12, color: NAVY }} />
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
                              <i className={row.icon} style={{ fontSize: 12, color: '#C99A1E' }} />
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
                  const list = card.kind === 'pagi' ? DZIKIR_PAGI : DZIKIR_PETANG;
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
                            <i className="ri-time-line" style={{ fontSize: 14 }} />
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
                            <i className="ri-arrow-right-s-line" style={{ fontSize: 16 }} />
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
                          <i className="ri-check-double-line text-white" style={{ fontSize: 13 }} />
                        )}
                        {state === 'half' && (
                          <i className="ri-check-line" style={{ fontSize: 13, color: NAVY }} />
                        )}
                      </span>
                      <span className="mt-0.5 text-[9px] font-semibold text-gray-400">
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
                  <i className="ri-fire-fill" style={{ fontSize: 20, color: '#F97316' }} />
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
                  {streakStats.days.map(({ date, state }) => (
                    <div key={date.toISOString()} className="flex flex-1 flex-col items-center">
                      <span className="text-[10px] font-semibold text-gray-500">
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
                          <i className="ri-check-double-line text-white" style={{ fontSize: 14 }} />
                        )}
                        {state === 'half' && (
                          <i className="ri-check-line" style={{ fontSize: 14, color: NAVY }} />
                        )}
                      </span>
                      <span className="mt-0.5 text-[9px] text-gray-400">{date.getDate()}</span>
                    </div>
                  ))}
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

              <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <i className="ri-calendar-2-line" style={{ fontSize: 20, color: NAVY }} />
                  <p className="flex-1 text-base font-bold" style={{ color: NAVY }}>
                    Kalender Dzikir
                  </p>
                  <button
                    type="button"
                    aria-label="Bulan sebelumnya"
                    onClick={() => shiftCalMonth(-1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-600"
                  >
                    <i className="ri-arrow-left-s-line" style={{ fontSize: 18 }} />
                  </button>
                  <span className="w-[104px] text-center text-xs font-bold" style={{ color: NAVY }}>
                    {calMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    aria-label="Bulan berikutnya"
                    disabled={calData.isCurrentMonth}
                    onClick={() => shiftCalMonth(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-600 disabled:opacity-35"
                  >
                    <i className="ri-arrow-right-s-line" style={{ fontSize: 18 }} />
                  </button>
                </div>

                <p className="mt-2 text-[11px] text-gray-500">
                  <span className="font-bold" style={{ color: NAVY }}>
                    {calData.full}
                  </span>{' '}
                  hari lengkap ·{' '}
                  <span className="font-bold" style={{ color: '#9B7510' }}>
                    {calData.half}
                  </span>{' '}
                  hari sebagian
                </p>

                <div className="mt-3 grid grid-cols-7 gap-1">
                  {['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'].map((d) => (
                    <span key={d} className="text-center text-[10px] font-semibold text-gray-400">
                      {d}
                    </span>
                  ))}
                  {Array.from({ length: calData.offset }, (_, idx) => (
                    <span key={`pad-${idx}`} />
                  ))}
                  {calData.cells.map((c) => (
                    <span
                      key={c.day}
                      className="flex h-9 items-center justify-center rounded-lg text-xs font-bold"
                      style={{
                        backgroundColor:
                          c.state === 'full'
                            ? NAVY
                            : c.state === 'half'
                              ? GOLD
                              : c.future
                                ? 'transparent'
                                : '#f3f4f6',
                        color:
                          c.state === 'full'
                            ? '#fff'
                            : c.state === 'half'
                              ? NAVY
                              : c.future
                                ? '#d1d5db'
                                : '#6b7280',
                        border: c.isToday ? `2px solid ${GOLD}` : undefined,
                      }}
                    >
                      {c.day}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="h-12 shrink-0" />
        </div>
      </div>

      {showDatePicker && (
        <DatePickerSheet
          selected={selectedDate}
          onClose={() => setShowDatePicker(false)}
          onApply={(d) => {
            setSelectedDate(d);
            setShowDatePicker(false);
          }}
        />
      )}

      {showLocationPicker && (
        <LocationPickerSheet
          current={location}
          onSelect={(loc) => {
            saveLocation(loc);
            setLocation(loc);
            setShowLocationPicker(false);
            showToast('Lokasi diperbarui', `Jadwal dzikir disesuaikan ke ${loc.name}.`);
          }}
          onClose={() => setShowLocationPicker(false)}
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

function LocationPickerSheet({
  current,
  onSelect,
  onClose,
}: {
  current: UserLocation;
  onSelect: (loc: UserLocation) => void;
  onClose: () => void;
}) {
  const sheet = useSheetDrag(true, onClose);
  const [locating, setLocating] = useState(false);

  const handleGps = async () => {
    setLocating(true);
    try {
      const loc = await detectGpsLocation();
      onSelect(loc);
    } catch {
      showToast('Izin lokasi ditolak / GPS gagal', 'Pilih kota secara manual di bawah ini.');
    } finally {
      setLocating(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40`}
      />
      <div
        ref={sheet.panelRef}
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 rounded-t-[24px] bg-white p-5 pb-8`}
        style={{ animationDuration: sheet.closing ? undefined : '420ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cursor-grab touch-none" {...sheet.dragHandlers}>
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
          <p className="mt-3 text-base font-bold" style={{ color: NAVY }}>
            Pilih Lokasi Jadwal Shalat
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            Menentukan jadwal sholat, waktu adzan, dan rentang dzikir pagi–petang.
          </p>
        </div>

        <button
          type="button"
          disabled={locating}
          onClick={() => void handleGps()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white disabled:opacity-60"
          style={{ backgroundColor: NAVY }}
        >
          <i
            className={locating ? 'ri-loader-4-line animate-spin' : 'ri-crosshair-2-line'}
            style={{ fontSize: 16 }}
          />
          {locating ? 'Mencari koordinat GPS…' : 'Gunakan Lokasi Perangkat (GPS)'}
        </button>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {(CITIES.length ? CITIES : INDONESIAN_CITIES).map((c) => {
            const active = current.name === c.name;
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => onSelect({ ...c, source: 'city' })}
                className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-semibold"
                style={
                  active
                    ? { borderColor: GOLD, backgroundColor: `${GOLD}18`, color: NAVY }
                    : { borderColor: '#e5e7eb', color: '#374151' }
                }
              >
                <span>{c.name}</span>
                {active && <i className="ri-check-line" style={{ color: NAVY, fontSize: 16 }} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
