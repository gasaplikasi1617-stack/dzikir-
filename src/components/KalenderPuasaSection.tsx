import { Check, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { getDzikirDailyLog, showToast } from '../utils/dzikirStorage';
import { IconPuasa } from './Icons';
import {
  formatClock,
  getPrayerTimes,
  toDateKey,
  type AdzanSettings,
  type UserLocation,
} from '../utils/prayerAndHijri';
import {
  getDayFastingInfo,
  getFastingLog,
  getMonthHijriSpan,
  getNextSunnahFast,
  matchesFastingFilter,
  toggleFastingLog,
  type DayFastingInfo,
  type FastingFilter,
} from '../utils/sunnahFasting';

const FOREST_GREEN = '#0B5D2E';
const FOREST_GREEN_DARK = '#084722';
const SUNNAH_YELLOW = '#FFD21F';
const BIDH_GREEN = '#5AE03E';
const SUNDAY_RED = '#EF1C1C';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const SHORT_DAY_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const MONTH_ONLY_FMT = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
});

const FILTER_OPTIONS: Array<{ id: FastingFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'senin_kamis', label: 'Senin-Kamis' },
  { id: 'ayyamul_bidh', label: 'Ayyamul Bidh' },
  { id: 'tahunan', label: 'Tahunan' },
];

export function KalenderPuasaSection({
  location,
  adzanSettings,
  pagiProgress,
  petangProgress,
  refreshTick,
}: {
  location: UserLocation;
  adzanSettings: AdzanSettings;
  pagiProgress: number;
  petangProgress: number;
  refreshTick: number;
}) {
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayKey = toDateKey(today);

  const [calMonth, setCalMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => today);
  const [filter, setFilter] = useState<FastingFilter>('semua');
  const [showNiatId, setShowNiatId] = useState<string | null>(null);
  const [fastingTick, setFastingTick] = useState(0);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const fastingLog = useMemo(() => getFastingLog(), [fastingTick]);

  const nextFast = useMemo(() => getNextSunnahFast(today, filter), [today, filter]);

  const nextFastPrayerTimes = useMemo(() => {
    if (!nextFast) return null;
    const times = getPrayerTimes(location.lat, location.lng, nextFast.info.date, adzanSettings);
    const imsak = new Date(times.fajr.getTime() - 10 * 60_000);
    return { imsak, fajr: times.fajr, maghrib: times.maghrib };
  }, [nextFast, location, adzanSettings]);

  const calData = useMemo(() => {
    const dzikirLog = getDzikirDailyLog();
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Minggu-pertama (M S S R K J S)
    const offset = calMonth.getDay();

    let fullDzikir = 0;
    let sunnahDaysCount = 0;
    let fastedCount = 0;
    let hasTahunanInMonth = false;
    let hasHaramInMonth = false;
    let hasRamadhanInMonth = false;

    const cells: Array<{
      date: Date;
      day: number;
      key: string;
      dzikirState: 'full' | 'half' | 'none';
      isToday: boolean;
      future: boolean;
      fasting: DayFastingInfo;
      matchesFilter: boolean;
      visibleItems: DayFastingInfo['items'];
      hasSeninKamis: boolean;
      hasBidh: boolean;
      hasTahunan: boolean;
      isHaramVisible: boolean;
      isWajibVisible: boolean;
      isFasted: boolean;
    }> = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(year, month, day);
      const key = toDateKey(cellDate);
      const entry = dzikirLog[key];
      const dzikirState: 'full' | 'half' | 'none' =
        entry?.pagi && entry?.petang ? 'full' : entry?.pagi || entry?.petang ? 'half' : 'none';
      if (dzikirState === 'full') fullDzikir++;

      const fasting = getDayFastingInfo(cellDate);
      const matches = matchesFastingFilter(fasting, filter);
      if (fasting.hasSunnah && matches) sunnahDaysCount++;

      const visibleItems = matches
        ? filter === 'semua'
          ? fasting.items
          : fasting.items.filter((i) => i.category === filter)
        : [];

      const hasSeninKamis = visibleItems.some((i) => i.category === 'senin_kamis');
      const hasBidh = visibleItems.some((i) => i.category === 'ayyamul_bidh');
      const hasTahunan = visibleItems.some((i) => i.category === 'tahunan');
      const isHaramVisible = fasting.isHaram && matches;
      const isWajibVisible = fasting.isWajib && matches;

      if (hasTahunan) hasTahunanInMonth = true;
      if (isHaramVisible) hasHaramInMonth = true;
      if (isWajibVisible) hasRamadhanInMonth = true;

      const isFasted = Boolean(fastingLog[key]);
      if (isFasted) fastedCount++;

      cells.push({
        date: cellDate,
        day,
        key,
        dzikirState,
        isToday: key === todayKey,
        future: cellDate.getTime() > today.getTime(),
        fasting,
        matchesFilter: matches,
        visibleItems,
        hasSeninKamis,
        hasBidh,
        hasTahunan,
        isHaramVisible,
        isWajibVisible,
        isFasted,
      });
    }

    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const hijriSpan = getMonthHijriSpan(year, month);

    return {
      offset,
      cells,
      fullDzikir,
      sunnahDaysCount,
      fastedCount,
      isCurrentMonth,
      hijriSpan,
      hasTahunanInMonth,
      hasHaramInMonth,
      hasRamadhanInMonth,
    };
  }, [calMonth, filter, fastingLog, pagiProgress, petangProgress, refreshTick, today, todayKey]);

  const selectedKey = toDateKey(selectedDate);
  const selectedFasting = useMemo(() => getDayFastingInfo(selectedDate), [selectedDate]);
  const selectedDzikir = useMemo(() => {
    const log = getDzikirDailyLog();
    return log[selectedKey] ?? { pagi: false, petang: false };
  }, [selectedKey, pagiProgress, petangProgress, refreshTick]);

  const selectedTimes = useMemo(() => {
    const times = getPrayerTimes(location.lat, location.lng, selectedDate, adzanSettings);
    const imsak = new Date(times.fajr.getTime() - 10 * 60_000);
    return { imsak, fajr: times.fajr, maghrib: times.maghrib };
  }, [location, selectedDate, adzanSettings]);

  const isSelectedFasted = Boolean(fastingLog[selectedKey]);
  const isSelectedFuture = selectedDate.getTime() > today.getTime();

  const shiftCalMonth = (delta: number) => {
    setCalMonth((cur) => new Date(cur.getFullYear(), cur.getMonth() + delta, 1));
  };

  const selectAndScrollToDetail = (target: Date) => {
    setSelectedDate(target);
    if (
      target.getFullYear() !== calMonth.getFullYear() ||
      target.getMonth() !== calMonth.getMonth()
    ) {
      setCalMonth(new Date(target.getFullYear(), target.getMonth(), 1));
    }
    setShowNiatId(null);
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleToggleFasted = () => {
    if (isSelectedFuture || selectedFasting.isHaram) return;
    const saved = toggleFastingLog(selectedKey);
    navigator.vibrate?.(saved ? [50, 40, 70] : 10);
    setFastingTick((t) => t + 1);
    showToast(
      saved ? 'Alhamdulillah, Tercatat' : 'Catatan Puasa Dihapus',
      saved
        ? `Puasa pada ${SHORT_DAY_FMT.format(selectedDate)} berhasil ditandai selesai.`
        : `Catatan puasa untuk ${SHORT_DAY_FMT.format(selectedDate)} dibatalkan.`,
      2200
    );
  };

  const detailStatusTitle = selectedFasting.isHaram
    ? 'Hari Terlarang Berpuasa'
    : selectedFasting.isWajib
      ? 'Puasa Wajib Ramadhan'
      : selectedFasting.hasSunnah
        ? 'Jadwal Puasa Sunnah'
        : 'Hari Biasa (Non-Jadwal Khusus)';

  const detailStatusColor = selectedFasting.primaryColor ?? FOREST_GREEN;

  return (
    <div className="mt-4 space-y-4">
      {/* 1. Hero Focal Card: Puasa Sunnah Terdekat */}
      {nextFast && nextFastPrayerTimes && (
        <div
          className="rounded-2xl p-4 text-white shadow-sm"
          style={{
            background: `linear-gradient(135deg, ${FOREST_GREEN_DARK} 0%, ${FOREST_GREEN} 60%, #15803D 100%)`,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-white/85">
                Puasa Sunnah Terdekat
                <span aria-hidden="true"> · </span>
                <span className="font-extrabold" style={{ color: SUNNAH_YELLOW }}>
                  {nextFast.daysAhead === 0
                    ? 'HARI INI'
                    : nextFast.daysAhead === 1
                      ? 'BESOK'
                      : `${nextFast.daysAhead} HARI LAGI`}
                </span>
              </p>
              <p className="mt-1 text-lg font-black leading-snug tracking-tight text-balance">
                {nextFast.info.items.map((i) => i.name.replace(/^Puasa\s+/, '')).join(' + ')}
              </p>
              <p className="mt-0.5 text-xs font-medium text-white/90">
                {FULL_DATE_FMT.format(nextFast.info.date)}
                <span aria-hidden="true"> · </span>
                <span className="font-bold" style={{ color: SUNNAH_YELLOW }}>
                  {nextFast.info.hijri.day} {nextFast.info.hijri.monthName}{' '}
                  {nextFast.info.hijri.year} H
                </span>
              </p>
            </div>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'rgba(255,210,31,0.2)', color: SUNNAH_YELLOW }}
            >
              <IconPuasa size={23} strokeWidth={1.65} />
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/20 pt-2.5 text-[11px]">
            <span className="font-semibold tabular-nums text-white/90">
              Imsak {formatClock(nextFastPrayerTimes.imsak)}
              <span aria-hidden="true"> · </span>
              Subuh {formatClock(nextFastPrayerTimes.fajr)}
              <span aria-hidden="true"> · </span>
              Buka {formatClock(nextFastPrayerTimes.maghrib)}
            </span>
            <button
              type="button"
              onClick={() => selectAndScrollToDetail(nextFast.info.date)}
              className="shrink-0 whitespace-nowrap font-extrabold transition-opacity active:opacity-75"
              style={{ color: SUNNAH_YELLOW }}
            >
              Lihat Detail &amp; Niat →
            </button>
          </div>
        </div>
      )}

      {/* 2. Poster Kalender Puasa Sunnah (Warm Cream + Forest Green Hills) */}
      <div
        className="relative overflow-hidden rounded-3xl px-3.5 pb-6 pt-5 shadow-md"
        style={{ backgroundColor: '#FAF7F0' }}
      >
        {/* Subtle Concentric Decorative Wave Lines + Deep Green Corner Hills */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[54%] w-full"
        >
          <g fill="none" stroke="#E5DFD2" strokeWidth="1.25">
            <circle cx="30" cy="215" r="70" />
            <circle cx="30" cy="215" r="95" />
            <circle cx="30" cy="215" r="120" />
            <circle cx="30" cy="215" r="145" />
            <circle cx="30" cy="215" r="170" />
            <circle cx="370" cy="215" r="75" />
            <circle cx="370" cy="215" r="100" />
            <circle cx="370" cy="215" r="125" />
            <circle cx="370" cy="215" r="150" />
            <circle cx="370" cy="215" r="175" />
          </g>
          <path d="M0,180 Q75,152 155,220 L0,220 Z" fill="#0B5D2E" />
          <path d="M225,220 Q320,148 400,178 L400,220 Z" fill="#084722" />
        </svg>

        {/* Top Poster Title + Script Month & Controls */}
        <div className="relative z-10 text-center">
          <h2
            className="text-[22px] font-black tracking-tight"
            style={{
              color: '#FFD426',
              WebkitTextStroke: '1.5px #18181B',
              paintOrder: 'stroke fill',
              textShadow: '0 2px 0 #18181B',
            }}
          >
            Kalender Puasa Sunnah
          </h2>

          <div className="mt-1 flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => shiftCalMonth(-1)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#0B5D2E] shadow-xs ring-1 ring-black/5 transition-transform active:scale-95"
            >
              <ChevronLeft size={18} strokeWidth={2.25} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p
                className="text-[36px] font-bold leading-none text-[#111827]"
                style={{ fontFamily: "'Caveat', cursive" }}
              >
                {MONTH_ONLY_FMT.format(calMonth)}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold text-stone-600">
                <span>{calMonth.getFullYear()}</span>
                <span aria-hidden="true">·</span>
                <span>{calData.hijriSpan}</span>
                {!calData.isCurrentMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                      setSelectedDate(today);
                    }}
                    className="rounded-full bg-[#0B5D2E] px-2 py-0.5 text-[10px] font-extrabold text-white active:scale-95"
                  >
                    Hari Ini
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => shiftCalMonth(1)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#0B5D2E] shadow-xs ring-1 ring-black/5 transition-transform active:scale-95"
            >
              <ChevronRight size={18} strokeWidth={2.25} />
            </button>
          </div>
        </div>

        {/* White Calendar Card */}
        <div
          className="relative z-10 mt-3 rounded-[26px] bg-white px-2.5 py-4"
          style={{ boxShadow: '0 8px 24px -6px rgba(11, 93, 46, 0.14)' }}
        >
          {/* Forest Green Rounded-Full Weekday Bar (Sunday-first: M S S R K J S) */}
          <div
            className="grid grid-cols-7 rounded-full py-2 text-center"
            style={{ backgroundColor: FOREST_GREEN }}
          >
            {['M', 'S', 'S', 'R', 'K', 'J', 'S'].map((d, idx) => (
              <span key={`${d}-${idx}`} className="text-[13px] font-black text-white">
                {d}
              </span>
            ))}
          </div>

          {/* Seamless 7-Column Calendar Grid */}
          <div className="mt-2.5 grid grid-cols-7 gap-y-0">
            {Array.from({ length: calData.offset }, (_, idx) => (
              <span key={`pad-${idx}`} className="h-11" />
            ))}

            {calData.cells.map((c, idx) => {
              const isSelected = c.key === selectedKey;
              const isSunday = c.date.getDay() === 0;

              const prevHasYellow = idx >= 7 && calData.cells[idx - 7]?.hasSeninKamis;
              const nextHasYellow =
                idx + 7 < calData.cells.length && calData.cells[idx + 7]?.hasSeninKamis;

              const yellowCapClass =
                !prevHasYellow && !nextHasYellow
                  ? 'rounded-full'
                  : !prevHasYellow && nextHasYellow
                    ? 'rounded-t-full'
                    : prevHasYellow && !nextHasYellow
                      ? 'rounded-b-full'
                      : 'rounded-none';

              // Determine disc highlight color (Ayyamul Bidh green circle, Haram red, Ramadhan deep green, Tahunan orange)
              let discBg: string | null = null;
              let isDarkDisc = false;
              if (c.hasBidh) {
                discBg = BIDH_GREEN;
              } else if (c.isHaramVisible) {
                discBg = '#DC2626';
                isDarkDisc = true;
              } else if (c.isWajibVisible) {
                discBg = FOREST_GREEN;
                isDarkDisc = true;
              } else if (c.hasTahunan) {
                discBg = '#FB923C';
              }

              const numberColor = isDarkDisc
                ? '#FFFFFF'
                : isSunday
                  ? discBg === BIDH_GREEN
                    ? '#B91C1C'
                    : SUNDAY_RED
                  : '#111827';

              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectAndScrollToDetail(c.date)}
                  aria-label={`${c.day} ${MONTH_ONLY_FMT.format(calMonth)}, ${c.fasting.hijri.day} ${c.fasting.hijri.monthName}${c.visibleItems.length ? `, ${c.visibleItems.map((i) => i.name).join(' dan ')}` : ''}`}
                  className={`relative flex h-11 w-full items-center justify-center transition-transform active:scale-95 ${
                    isSelected ? 'z-20' : ''
                  }`}
                >
                  {/* Continuous vertical yellow capsule strip for Senin & Kamis */}
                  {c.hasSeninKamis && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 left-1/2 w-[36px] -translate-x-1/2 ${yellowCapClass}`}
                      style={{ backgroundColor: SUNNAH_YELLOW }}
                    />
                  )}

                  {/* Circular badge layer for Ayyamul Bidh / Tahunan / Haram / Selected */}
                  <span
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-black leading-none tabular-nums transition-shadow ${
                      isSelected
                        ? 'ring-2 ring-[#0B5D2E] ring-offset-1'
                        : c.isToday
                          ? 'ring-[1.5px] ring-[#0B5D2E]/55'
                          : ''
                    }`}
                    style={{
                      backgroundColor: discBg ?? 'transparent',
                      color: numberColor,
                    }}
                  >
                    {c.day}

                    {/* Completed fasting mini-check badge */}
                    {c.isFasted && (
                      <span
                        className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white"
                        style={{ backgroundColor: '#15803D', color: '#FFFFFF' }}
                        title="Puasa selesai"
                      >
                        <Check size={8} strokeWidth={3} />
                      </span>
                    )}

                    {/* Dzikir progress dot */}
                    {c.dzikirState !== 'none' && (
                      <span
                        className="absolute -bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full border border-white"
                        style={{
                          backgroundColor: c.dzikirState === 'full' ? NAVY : GOLD,
                        }}
                        title={
                          c.dzikirState === 'full' ? 'Dzikir pagi & petang' : 'Dzikir sebagian'
                        }
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Legend Area Matching Reference Style */}
        <div className="relative z-10 mt-4 flex flex-col items-center gap-1.5">
          <div className="inline-flex flex-col gap-1.5 rounded-2xl bg-[#FAF7F0]/90 px-3.5 py-2 backdrop-blur-[2px]">
            <div className="flex items-center gap-2.5">
              <span
                className="h-5 w-5 shrink-0 rounded-full"
                style={{ backgroundColor: SUNNAH_YELLOW }}
              />
              <span className="text-xs font-extrabold text-[#111827]">Puasa Senin-Kamis</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className="h-5 w-5 shrink-0 rounded-full"
                style={{ backgroundColor: BIDH_GREEN }}
              />
              <span className="text-xs font-extrabold text-[#111827]">Puasa Ayyamul Bidh</span>
            </div>
            {(calData.hasTahunanInMonth ||
              calData.hasRamadhanInMonth ||
              calData.hasHaramInMonth) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-200/80 pt-1.5 text-[10.5px] font-bold text-stone-700">
                {calData.hasTahunanInMonth && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#FB923C]" />
                    Puasa Tahunan
                  </span>
                )}
                {calData.hasRamadhanInMonth && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: FOREST_GREEN }} />
                    Puasa Ramadhan
                  </span>
                )}
                {calData.hasHaramInMonth && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-[#DC2626]" />
                    Terlarang Puasa
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Filter, Monthly Summary & Selected Date Detail Panel */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        {/* Segmented Filter Controls */}
        <div
          className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1"
          role="tablist"
          aria-label="Filter jenis puasa sunnah"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.id)}
                className="whitespace-nowrap rounded-lg py-1.5 text-[11px] font-bold transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: FOREST_GREEN,
                        color: '#ffffff',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
                      }
                    : { color: '#4b5563' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Monthly Stats */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-gray-600 tabular-nums">
          <span>
            <b style={{ color: '#D97706' }}>{calData.sunnahDaysCount}</b> hari puasa sunnah
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: '#15803D' }}>{calData.fastedCount}</b> puasa selesai
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: NAVY }}>{calData.fullDzikir}</b> dzikir penuh
          </span>
        </div>

        {/* Selected Date Detail Panel */}
        <div ref={detailRef} className="mt-3.5 border-t border-gray-100 pt-3.5">
          <div
            className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-white"
            style={{ backgroundColor: detailStatusColor }}
          >
            <span className="text-xs font-extrabold">{detailStatusTitle}</span>
            <span className="text-[11px] font-bold opacity-95">
              {selectedFasting.hijri.day} {selectedFasting.hijri.monthName}{' '}
              {selectedFasting.hijri.year} H
            </span>
          </div>

          <div className="mt-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className="text-sm font-extrabold"
                style={{ color: selectedDate.getDay() === 0 ? SUNDAY_RED : NAVY }}
              >
                {FULL_DATE_FMT.format(selectedDate)}
              </p>
              {!isSelectedFuture && (
                <p className="mt-0.5 text-[11px] text-gray-600">
                  Status Dzikir:{' '}
                  <span
                    className="font-bold"
                    style={{ color: selectedDzikir.pagi ? '#059669' : '#6b7280' }}
                  >
                    Pagi {selectedDzikir.pagi ? 'Selesai' : 'Belum'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span
                    className="font-bold"
                    style={{ color: selectedDzikir.petang ? '#059669' : '#6b7280' }}
                  >
                    Petang {selectedDzikir.petang ? 'Selesai' : 'Belum'}
                  </span>
                </p>
              )}
            </div>
            <div className="shrink-0 text-right text-[11px] tabular-nums text-gray-600">
              <p>
                Imsak <b style={{ color: NAVY }}>{formatClock(selectedTimes.imsak)}</b>
              </p>
              <p>
                Buka <b style={{ color: '#059669' }}>{formatClock(selectedTimes.maghrib)}</b>
              </p>
            </div>
          </div>

          {selectedFasting.items.length > 0 ? (
            <div className="mt-3 divide-y divide-gray-100">
              {selectedFasting.items.map((item) => {
                const niatOpen = showNiatId === item.id;
                return (
                  <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p
                          className="flex items-center gap-1.5 text-xs font-extrabold"
                          style={{ color: item.color }}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span>{item.name}</span>
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-gray-600">
                          {item.virtue}
                        </p>
                      </div>
                      {item.niatArabic && (
                        <button
                          type="button"
                          onClick={() => setShowNiatId(niatOpen ? null : item.id)}
                          className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                          style={{ backgroundColor: `${FOREST_GREEN}14`, color: FOREST_GREEN }}
                        >
                          {niatOpen ? 'Tutup Niat' : 'Baca Niat'}
                        </button>
                      )}
                    </div>

                    {niatOpen && item.niatArabic && (
                      <div className="mt-2.5 rounded-xl bg-gray-50 p-3">
                        <p
                          dir="rtl"
                          className="text-right text-base font-semibold leading-loose"
                          style={{ fontFamily: "'Noto Naskh Arabic', serif", color: NAVY }}
                        >
                          {item.niatArabic}
                        </p>
                        <p className="mt-1.5 text-[11px] font-semibold italic text-gray-700">
                          {item.niatLatin}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-500">"{item.niatMeaning}"</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-gray-600">
              Tidak ada jadwal puasa sunnah khusus pada tanggal ini. Puasa sunnah Daud atau qadha
              tetap boleh diniatkan selama bukan pada hari terlarang.
            </p>
          )}

          {!isSelectedFuture && !selectedFasting.isHaram && (
            <button
              type="button"
              onClick={handleToggleFasted}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold transition-transform active:scale-[0.98]"
              style={
                isSelectedFasted
                  ? { backgroundColor: '#DCFCE7', color: '#15803D' }
                  : { backgroundColor: FOREST_GREEN, color: '#ffffff' }
              }
            >
              <CheckCircle2 size={16} strokeWidth={1.75} />
              {isSelectedFasted ? 'Puasa Ditandai Selesai (Ketuk untuk Batal)' : 'Tandai Puasa Selesai'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
