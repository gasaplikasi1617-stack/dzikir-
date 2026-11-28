import { useMemo, useRef, useState } from 'react';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { getDzikirDailyLog, showToast } from '../utils/dzikirStorage';
import {
  formatClock,
  getPrayerTimes,
  toDateKey,
  type AdzanSettings,
  type UserLocation,
} from '../utils/prayerAndHijri';
import {
  FASTING_GUIDE_SUMMARY,
  getDayFastingInfo,
  getFastingLog,
  getMonthHijriSpan,
  getNextSunnahFast,
  matchesFastingFilter,
  toggleFastingLog,
  type DayFastingInfo,
  type FastingFilter,
} from '../utils/sunnahFasting';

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

const FILTER_OPTIONS: Array<{ id: FastingFilter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'senin_kamis', label: 'Senin-Kamis' },
  { id: 'ayyamul_bidh', label: 'Ayyamul Bidh' },
  { id: 'tahunan', label: 'Tahunan' },
];

const COLOR_LEGEND_ITEMS: Array<{
  color: string;
  textColor?: string;
  title: string;
  desc: string;
}> = [
  {
    color: '#0284C7',
    title: 'Senin & Kamis',
    desc: 'Puasa sunnah pekanan',
  },
  {
    color: '#059669',
    title: 'Ayyamul Bidh',
    desc: 'Tgl 13, 14, 15 Hijriyah',
  },
  {
    color: '#D97706',
    title: 'Puasa Tahunan',
    desc: 'Arafah, Asyura, Syawal, dll',
  },
  {
    color: '#DC2626',
    title: 'Terlarang Puasa',
    desc: 'Idul Fitri, Adha & Tasyrik',
  },
  {
    color: NAVY,
    title: 'Dzikir Penuh',
    desc: 'Pagi & Petang selesai',
  },
  {
    color: GOLD,
    textColor: NAVY,
    title: 'Dzikir Sebagian',
    desc: 'Pagi atau Petang saja',
  },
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
  const [showGuide, setShowGuide] = useState(false);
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
    const offset = (calMonth.getDay() + 6) % 7;

    let fullDzikir = 0;
    let halfDzikir = 0;
    let sunnahDaysCount = 0;
    let fastedCount = 0;

    const cells: Array<{
      date: Date;
      day: number;
      key: string;
      dzikirState: 'full' | 'half' | 'none';
      isToday: boolean;
      future: boolean;
      fasting: DayFastingInfo;
      matchesFilter: boolean;
      isFasted: boolean;
    }> = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(year, month, day);
      const key = toDateKey(cellDate);
      const entry = dzikirLog[key];
      const dzikirState: 'full' | 'half' | 'none' =
        entry?.pagi && entry?.petang ? 'full' : entry?.pagi || entry?.petang ? 'half' : 'none';
      if (dzikirState === 'full') fullDzikir++;
      else if (dzikirState === 'half') halfDzikir++;

      const fasting = getDayFastingInfo(cellDate);
      const matches = matchesFastingFilter(fasting, filter);
      if (fasting.hasSunnah && matches) sunnahDaysCount++;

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
        isFasted,
      });
    }

    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const hijriSpan = getMonthHijriSpan(year, month);

    return {
      offset,
      cells,
      fullDzikir,
      halfDzikir,
      sunnahDaysCount,
      fastedCount,
      isCurrentMonth,
      hijriSpan,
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

  const monthAgenda = useMemo(
    () => calData.cells.filter((c) => c.matchesFilter),
    [calData.cells]
  );

  const hasRamadhanInMonth = useMemo(
    () => calData.cells.some((c) => c.fasting.isWajib),
    [calData.cells]
  );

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

  const detailStatusColor = selectedFasting.primaryColor ?? NAVY;

  return (
    <div className="mt-4 space-y-4">
      {/* 1. Hero Focal Card: Puasa Sunnah Terdekat */}
      {nextFast && nextFastPrayerTimes && (
        <div
          className="rounded-2xl p-4 text-white shadow-sm"
          style={{
            background: 'linear-gradient(135deg, #0F233D 0%, #1E3A5F 52%, #059669 100%)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-white/80">
                Puasa Sunnah Terdekat
                <span aria-hidden="true"> · </span>
                <span className="font-extrabold" style={{ color: GOLD }}>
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
                <span className="font-bold" style={{ color: GOLD }}>
                  {nextFast.info.hijri.day} {nextFast.info.hijri.monthName}{' '}
                  {nextFast.info.hijri.year} H
                </span>
              </p>
            </div>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'rgba(232,185,48,0.22)', color: GOLD }}
            >
              <i className="ri-moon-clear-fill" style={{ fontSize: 22 }} />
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
              style={{ color: GOLD }}
            >
              Lihat Detail &amp; Niat →
            </button>
          </div>
        </div>
      )}

      {/* 2. Kalender Dzikir & Puasa Sunnah Interaktif */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <i className="ri-calendar-2-line shrink-0" style={{ fontSize: 20, color: NAVY }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-extrabold leading-tight" style={{ color: NAVY }}>
              Kalender Dzikir &amp; Puasa
            </p>
            <p className="truncate text-[11px] font-semibold text-gray-500">{calData.hijriSpan}</p>
          </div>
          {!calData.isCurrentMonth && (
            <button
              type="button"
              onClick={() => {
                setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                setSelectedDate(today);
              }}
              className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95"
              style={{ backgroundColor: `${NAVY}14`, color: NAVY }}
            >
              Hari Ini
            </button>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => shiftCalMonth(-1)}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-700 active:scale-95"
            >
              <i className="ri-arrow-left-s-line" style={{ fontSize: 18 }} />
            </button>
            <span
              className="w-[92px] text-center text-xs font-extrabold leading-tight"
              style={{ color: NAVY }}
            >
              {calMonth.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}
            </span>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => shiftCalMonth(1)}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-700 active:scale-95"
            >
              <i className="ri-arrow-right-s-line" style={{ fontSize: 18 }} />
            </button>
          </div>
        </div>

        {/* Segmented Filter Controls */}
        <div
          className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1"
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
                        backgroundColor: NAVY,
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

        {/* Unboxed Monthly Stats Metadata */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-gray-600 tabular-nums">
          <span>
            <b style={{ color: '#0284C7' }}>{calData.sunnahDaysCount}</b> hari puasa sunnah
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: '#059669' }}>{calData.fastedCount}</b> puasa selesai
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: NAVY }}>{calData.fullDzikir}</b> dzikir penuh
          </span>
        </div>

        {/* 7-Column High-Contrast Calendar Grid */}
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'].map((d, idx) => (
            <span
              key={d}
              className="pb-1 text-center text-[11px] font-extrabold"
              style={{ color: idx === 0 || idx === 3 ? '#0284C7' : '#6b7280' }}
            >
              {d}
            </span>
          ))}
          {Array.from({ length: calData.offset }, (_, idx) => (
            <span key={`pad-${idx}`} />
          ))}
          {calData.cells.map((c) => {
            const isSelected = c.key === selectedKey;
            const visibleItems = c.matchesFilter
              ? filter === 'semua'
                ? c.fasting.items
                : c.fasting.items.filter((i) => i.category === filter)
              : [];

            const primaryItem = visibleItems[0];
            const hasOverlap = visibleItems.length > 1;
            const hasSpecial = visibleItems.some((i) => i.category === 'tahunan');
            const hasBidh = visibleItems.some((i) => i.category === 'ayyamul_bidh');
            const hasSeninKamis = visibleItems.some((i) => i.category === 'senin_kamis');

            // Determine bold, unmistakable solid background color
            let cellBg = c.future ? '#F8FAFC' : '#E5E7EB';
            let cellTextColor = c.future ? '#4B5563' : '#1F2937';
            let secondaryTextColor = '#6B7280';
            let microLabel = '';
            let isSolidColored = false;

            if (primaryItem) {
              isSolidColored = true;
              if (c.fasting.isHaram) {
                cellBg = '#DC2626';
                microLabel = primaryItem.cellLabel;
              } else if (c.fasting.isWajib) {
                cellBg = '#4F46E5';
                microLabel = primaryItem.cellLabel;
              } else if (hasSpecial) {
                cellBg = '#D97706';
                microLabel = hasOverlap ? `${primaryItem.cellLabel}+` : primaryItem.cellLabel;
              } else if (hasBidh) {
                cellBg = '#059669';
                microLabel = hasSeninKamis ? 'Bidh+' : 'Bidh';
              } else {
                cellBg = '#0284C7';
                microLabel = primaryItem.cellLabel;
              }
              cellTextColor = '#FFFFFF';
              secondaryTextColor = 'rgba(255,255,255,0.88)';
            } else if (c.dzikirState === 'full') {
              isSolidColored = true;
              cellBg = NAVY;
              cellTextColor = '#FFFFFF';
              secondaryTextColor = 'rgba(255,255,255,0.82)';
              microLabel = 'Dzikir';
            } else if (c.dzikirState === 'half') {
              isSolidColored = true;
              cellBg = GOLD;
              cellTextColor = NAVY;
              secondaryTextColor = 'rgba(30,58,95,0.85)';
              microLabel = '½ Dzikir';
            }

            // Highlight overlapping secondary fast border (e.g. Ayyamul Bidh + Senin-Kamis)
            const overlapRing =
              hasOverlap && hasSeninKamis && (hasBidh || hasSpecial)
                ? '#38BDF8'
                : undefined;

            const boxShadow = isSelected
              ? `0 0 0 2px #FFFFFF, 0 0 0 4px #111827`
              : c.isToday
                ? `0 0 0 2px #FFFFFF, 0 0 0 3.5px ${GOLD}`
                : overlapRing
                  ? `inset 0 -3px 0 0 ${overlapRing}`
                  : undefined;

            return (
              <button
                key={c.key}
                type="button"
                onClick={() => selectAndScrollToDetail(c.date)}
                aria-label={`${c.day} ${calMonth.toLocaleDateString('id-ID', { month: 'long' })}, ${c.fasting.hijri.day} ${c.fasting.hijri.monthName}${visibleItems.length ? `, ${visibleItems.map((i) => i.name).join(' dan ')}` : ''}`}
                className={`relative flex min-h-[58px] flex-col items-center justify-between rounded-xl px-0.5 py-1.5 transition-transform active:scale-95 ${
                  isSelected ? 'z-10' : ''
                }`}
                style={{
                  backgroundColor: cellBg,
                  color: cellTextColor,
                  boxShadow,
                }}
              >
                {/* Top-left Dzikir dot indicator on fasting-colored days */}
                {primaryItem && c.dzikirState !== 'none' && (
                  <span
                    className="absolute left-1 top-1 h-2 w-2 rounded-full border border-white"
                    style={{
                      backgroundColor: c.dzikirState === 'full' ? GOLD : '#FDE68A',
                    }}
                    title={c.dzikirState === 'full' ? 'Dzikir lengkap' : 'Dzikir sebagian'}
                  />
                )}

                {/* Top-right Check indicator if fasting marked completed */}
                {c.isFasted && (
                  <span
                    className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white"
                    style={{ backgroundColor: '#16A34A', color: '#FFFFFF' }}
                    title="Puasa selesai"
                  >
                    <i className="ri-check-line" style={{ fontSize: 9 }} />
                  </span>
                )}

                <span className="text-[13px] font-black leading-none tabular-nums">{c.day}</span>

                <span
                  className="text-[9px] font-bold leading-none tabular-nums"
                  style={{ color: secondaryTextColor }}
                >
                  {c.fasting.hijri.day} H
                </span>

                <span
                  className="w-full truncate text-center text-[8.5px] font-extrabold leading-none tracking-tight"
                  style={{
                    color: isSolidColored ? '#FFFFFF' : '#9CA3AF',
                    ...(c.dzikirState === 'half' && !primaryItem ? { color: NAVY } : {}),
                  }}
                >
                  {microLabel || (c.isToday ? 'Hari Ini' : '\u00A0')}
                </span>
              </button>
            );
          })}
        </div>

        {/* 2B. Keterangan Warna & Simbol yang Jelas dan Terstruktur */}
        <div className="mt-4 border-t border-gray-100 pt-3">
          <p className="text-xs font-extrabold" style={{ color: NAVY }}>
            Keterangan Warna &amp; Penanda Kalender
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
            {COLOR_LEGEND_ITEMS.map((item) => (
              <div key={item.title} className="flex items-center gap-2">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9px] font-black shadow-xs"
                  style={{
                    backgroundColor: item.color,
                    color: item.textColor ?? '#FFFFFF',
                  }}
                >
                  14
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-extrabold leading-tight text-gray-800">
                    {item.title}
                  </p>
                  <p className="truncate text-[10px] leading-tight text-gray-500">{item.desc}</p>
                </div>
              </div>
            ))}
            {hasRamadhanInMonth && (
              <div className="flex items-center gap-2">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9px] font-black text-white shadow-xs"
                  style={{ backgroundColor: '#4F46E5' }}
                >
                  14
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-extrabold leading-tight text-gray-800">
                    Puasa Ramadhan
                  </p>
                  <p className="truncate text-[10px] leading-tight text-gray-500">
                    Puasa wajib sebulan penuh
                  </p>
                </div>
              </div>
            )}
          </div>
          <p className="mt-2.5 text-[10px] leading-relaxed text-gray-500">
            <span className="font-bold text-gray-700">Catatan simbol:</span> Angka kecil (mis.{' '}
            <b>14 H</b>) adalah tanggal Hijriyah · Tanda <b>+</b> berarti dua puasa sunnah bersamaan ·
            Titik emas di pojok kiri menandakan dzikir tercatat · Centang hijau menandakan puasa selesai.
          </p>
        </div>

        {/* 3. Selected Date Detail Panel (bold status banner + complete info) */}
        <div ref={detailRef} className="mt-4 border-t border-gray-200 pt-4">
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
              <p className="text-sm font-extrabold" style={{ color: NAVY }}>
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
                        <p className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: item.color }}>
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
                          style={{ backgroundColor: `${NAVY}12`, color: NAVY }}
                        >
                          {niatOpen ? 'Tutup Niat' : 'Baca Niat'}
                        </button>
                      )}
                    </div>

                    {niatOpen && item.niatArabic && (
                      <div className="mt-2.5 rounded-xl bg-gray-50 p-3">
                        <p
                          dir="rtl"
                          className="text-right text-base leading-loose font-semibold"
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
              Tidak ada jadwal puasa sunnah khusus pada tanggal ini. Puasa sunnah Daud atau qadha tetap boleh diniatkan selama bukan pada hari terlarang.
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
                  : { backgroundColor: NAVY, color: '#ffffff' }
              }
            >
              <i
                className={isSelectedFasted ? 'ri-checkbox-circle-fill' : 'ri-checkbox-circle-line'}
                style={{ fontSize: 16 }}
              />
              {isSelectedFasted ? 'Puasa Ditandai Selesai (Ketuk untuk Batal)' : 'Tandai Puasa Selesai'}
            </button>
          )}
        </div>
      </div>

      {/* 4. Daftar Agenda Puasa Sunnah Bulan Ini */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold" style={{ color: NAVY }}>
              Agenda Puasa Bulan Ini
            </p>
            <p className="text-[11px] text-gray-500">
              {calMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
              <span aria-hidden="true"> · </span>
              {monthAgenda.length} jadwal
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
            style={{ backgroundColor: '#EEF3F9', color: NAVY }}
          >
            {showGuide ? 'Tutup Panduan' : 'Panduan Puasa'}
          </button>
        </div>

        {showGuide && (
          <div className="mt-3 divide-y divide-gray-100 border-y border-gray-100 py-1">
            {FASTING_GUIDE_SUMMARY.map((g) => (
              <div key={g.title} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold" style={{ color: g.color }}>
                    {g.title}
                  </p>
                  <span className="text-[10px] font-semibold text-gray-500">{g.timing}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">{g.note}</p>
              </div>
            ))}
          </div>
        )}

        {monthAgenda.length === 0 ? (
          <p className="mt-3 py-4 text-center text-xs text-gray-400">
            Tidak ada jadwal untuk filter ini pada bulan{' '}
            {calMonth.toLocaleDateString('id-ID', { month: 'long' })}.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-gray-100">
            {monthAgenda.map((c) => {
              const primary = c.fasting.items[0];
              const isSelected = c.key === selectedKey;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectAndScrollToDetail(c.date)}
                  className="flex min-h-[56px] w-full items-center gap-3 py-2.5 text-left transition-colors active:bg-gray-50"
                  style={isSelected ? { backgroundColor: `${GOLD}18` } : undefined}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: primary?.color ?? NAVY }}
                  >
                    <span className="text-xs font-black leading-none tabular-nums">{c.day}</span>
                    <span className="mt-0.5 text-[9px] font-semibold leading-none opacity-90">
                      {c.date.toLocaleDateString('id-ID', { weekday: 'short' })}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold" style={{ color: NAVY }}>
                      {c.fasting.items.map((i) => i.shortLabel).join(' + ')}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-gray-500">
                      {c.fasting.hijri.day} {c.fasting.hijri.monthName} {c.fasting.hijri.year} H
                      {c.isToday && ' · Hari ini'}
                      {c.isFasted && ' · Selesai'}
                    </p>
                  </div>
                  <i className="ri-arrow-right-s-line shrink-0 text-gray-400" style={{ fontSize: 18 }} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
