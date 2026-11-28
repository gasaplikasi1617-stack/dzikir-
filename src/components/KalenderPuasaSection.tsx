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

  return (
    <div className="mt-4 space-y-4">
      {/* 1. Hero Focal Card: Puasa Sunnah Terdekat */}
      {nextFast && nextFastPrayerTimes && (
        <div
          className="rounded-2xl p-4 text-white shadow-sm"
          style={{
            background: 'linear-gradient(135deg, #132942 0%, #1E3A5F 58%, #115E59 100%)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-white/75">
                Puasa Sunnah Terdekat
                <span aria-hidden="true"> · </span>
                {nextFast.daysAhead === 0
                  ? 'Hari Ini'
                  : nextFast.daysAhead === 1
                    ? 'Besok'
                    : `${nextFast.daysAhead} hari lagi`}
              </p>
              <p className="mt-1 text-lg font-extrabold leading-snug tracking-tight text-balance">
                {nextFast.info.items.map((i) => i.name.replace(/^Puasa\s+/, '')).join(' + ')}
              </p>
              <p className="mt-0.5 text-xs text-white/80">
                {FULL_DATE_FMT.format(nextFast.info.date)}
                <span aria-hidden="true"> · </span>
                <span style={{ color: GOLD }}>
                  {nextFast.info.hijri.day} {nextFast.info.hijri.monthName} {nextFast.info.hijri.year} H
                </span>
              </p>
            </div>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'rgba(232,185,48,0.18)', color: GOLD }}
            >
              <i className="ri-moon-clear-line" style={{ fontSize: 22 }} />
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/15 pt-2.5 text-[11px]">
            <span className="tabular-nums text-white/80">
              Imsak {formatClock(nextFastPrayerTimes.imsak)}
              <span aria-hidden="true"> · </span>
              Subuh {formatClock(nextFastPrayerTimes.fajr)}
              <span aria-hidden="true"> · </span>
              Buka {formatClock(nextFastPrayerTimes.maghrib)}
            </span>
            <button
              type="button"
              onClick={() => selectAndScrollToDetail(nextFast.info.date)}
              className="shrink-0 whitespace-nowrap font-bold transition-opacity active:opacity-75"
              style={{ color: GOLD }}
            >
              Detail &amp; Niat →
            </button>
          </div>
        </div>
      )}

      {/* 2. Kalender Dzikir & Puasa Sunnah Interaktif */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <i className="ri-calendar-2-line shrink-0" style={{ fontSize: 20, color: NAVY }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold leading-tight" style={{ color: NAVY }}>
              Kalender Dzikir &amp; Puasa
            </p>
            <p className="truncate text-[11px] text-gray-500">{calData.hijriSpan}</p>
          </div>
          {!calData.isCurrentMonth && (
            <button
              type="button"
              onClick={() => {
                setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                setSelectedDate(today);
              }}
              className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95"
              style={{ backgroundColor: `${NAVY}12`, color: NAVY }}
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
              className="w-[92px] text-center text-xs font-bold leading-tight"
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
                    ? { backgroundColor: '#ffffff', color: NAVY, boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }
                    : { color: '#6b7280' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Unboxed Monthly Stats Metadata */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500 tabular-nums">
          <span>
            <b style={{ color: NAVY }}>{calData.sunnahDaysCount}</b> hari puasa sunnah
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: '#0D9488' }}>{calData.fastedCount}</b> tertandai puasa
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b style={{ color: NAVY }}>{calData.fullDzikir}</b> dzikir penuh
          </span>
        </div>

        {/* 7-Column Calendar Grid */}
        <div className="mt-3 grid grid-cols-7 gap-1">
          {['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'].map((d, idx) => (
            <span
              key={d}
              className="pb-1 text-center text-[10px] font-bold"
              style={{ color: idx === 0 || idx === 3 ? '#0284C7' : '#9ca3af' }}
            >
              {d}
            </span>
          ))}
          {Array.from({ length: calData.offset }, (_, idx) => (
            <span key={`pad-${idx}`} />
          ))}
          {calData.cells.map((c) => {
            const isSelected = c.key === selectedKey;
            const showDot = c.matchesFilter;
            const hasSpecial = c.fasting.items.some((i) => i.category === 'tahunan');
            const hasBidh = c.fasting.items.some((i) => i.category === 'ayyamul_bidh');
            const hasSeninKamis = c.fasting.items.some((i) => i.category === 'senin_kamis');

            const isDarkSurface = c.dzikirState === 'full';
            const cellBg = isDarkSurface
              ? NAVY
              : c.dzikirState === 'half'
                ? `${GOLD}D9`
                : c.matchesFilter && !c.fasting.isHaram && !c.fasting.isWajib
                  ? hasBidh
                    ? 'rgba(13,148,136,0.09)'
                    : hasSpecial
                      ? 'rgba(217,119,6,0.11)'
                      : 'rgba(2,132,199,0.08)'
                  : c.fasting.isHaram
                    ? 'rgba(220,38,38,0.07)'
                    : c.future
                      ? '#F9FAFB'
                      : '#F3F4F6';

            const cellTextColor = isDarkSurface
              ? '#ffffff'
              : c.dzikirState === 'half'
                ? NAVY
                : c.fasting.isHaram
                  ? '#B91C1C'
                  : '#1F2937';

            return (
              <button
                key={c.key}
                type="button"
                onClick={() => selectAndScrollToDetail(c.date)}
                aria-label={`${c.day} ${calMonth.toLocaleDateString('id-ID', { month: 'long' })}, ${c.fasting.hijri.day} ${c.fasting.hijri.monthName}`}
                className="relative flex min-h-[48px] flex-col items-center justify-center rounded-xl transition-transform active:scale-95"
                style={{
                  backgroundColor: cellBg,
                  color: cellTextColor,
                  boxShadow: isSelected
                    ? `inset 0 0 0 2px ${isDarkSurface ? GOLD : NAVY}`
                    : c.isToday
                      ? `inset 0 0 0 1.5px ${GOLD}`
                      : undefined,
                }}
              >
                {/* Completed Sunnah Fasting Check Mark */}
                {c.isFasted && (
                  <span
                    className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full"
                    style={{ backgroundColor: '#16A34A', color: '#fff' }}
                    title="Puasa selesai"
                  >
                    <i className="ri-check-line" style={{ fontSize: 9 }} />
                  </span>
                )}

                <span className="text-[12px] font-bold leading-none tabular-nums">{c.day}</span>
                <span
                  className="mt-0.5 text-[9px] leading-none tabular-nums"
                  style={{
                    color: isDarkSurface
                      ? 'rgba(255,255,255,0.72)'
                      : c.dzikirState === 'half'
                        ? 'rgba(30,58,95,0.78)'
                        : '#6b7280',
                  }}
                >
                  {c.fasting.hijri.day}
                </span>

                {/* Fasting Category Dots */}
                <span className="mt-1 flex h-1.5 items-center justify-center gap-0.5">
                  {showDot && c.fasting.isHaram && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isDarkSurface ? '#FCA5A5' : '#DC2626',
                      }}
                    />
                  )}
                  {showDot && c.fasting.isWajib && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isDarkSurface ? '#A5B4FC' : '#4338CA',
                      }}
                    />
                  )}
                  {showDot && hasSpecial && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isDarkSurface ? GOLD : '#D97706',
                      }}
                    />
                  )}
                  {showDot && hasBidh && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isDarkSurface ? '#5EEAD4' : '#0D9488',
                      }}
                    />
                  )}
                  {showDot && hasSeninKamis && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isDarkSurface ? '#7DD3FC' : '#0284C7',
                      }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Unboxed Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[10px] text-gray-500">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#0284C7' }} />
            Senin-Kamis
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#0D9488' }} />
            Ayyamul Bidh
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#D97706' }} />
            Tahunan
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#DC2626' }} />
            Terlarang
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded" style={{ backgroundColor: NAVY }} />
            Dzikir Penuh
          </span>
        </div>

        {/* 3. Selected Date Detail Panel (hairline divider, no nested boxes) */}
        <div ref={detailRef} className="mt-4 border-t border-gray-100 pt-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-400">Detail Tanggal Terpilih</p>
              <p className="mt-0.5 text-sm font-extrabold" style={{ color: NAVY }}>
                {FULL_DATE_FMT.format(selectedDate)}
              </p>
              <p className="text-xs font-semibold" style={{ color: '#9B7510' }}>
                {selectedFasting.hijri.day} {selectedFasting.hijri.monthName}{' '}
                {selectedFasting.hijri.year} H
              </p>
            </div>
            <div className="shrink-0 text-right text-[11px] tabular-nums text-gray-500">
              <p>
                Imsak <b style={{ color: NAVY }}>{formatClock(selectedTimes.imsak)}</b>
              </p>
              <p>
                Buka <b style={{ color: NAVY }}>{formatClock(selectedTimes.maghrib)}</b>
              </p>
            </div>
          </div>

          {!isSelectedFuture && (
            <p className="mt-2 text-[11px] text-gray-500">
              Dzikir:{' '}
              <span className="font-semibold" style={{ color: selectedDzikir.pagi ? '#16A34A' : '#6b7280' }}>
                Pagi {selectedDzikir.pagi ? 'Selesai' : 'Belum'}
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold" style={{ color: selectedDzikir.petang ? '#16A34A' : '#6b7280' }}>
                Petang {selectedDzikir.petang ? 'Selesai' : 'Belum'}
              </span>
            </p>
          )}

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
                            className="h-2 w-2 shrink-0 rounded-full"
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
                          style={{ backgroundColor: `${NAVY}10`, color: NAVY }}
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
            <p className="mt-3 text-xs text-gray-500">
              Tidak ada jadwal puasa sunnah khusus pada tanggal ini. Puasa sunnah Daud atau qadha tetap boleh diniatkan bila tidak bertepatan dengan hari terlarang.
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
                  <p className="text-xs font-bold" style={{ color: g.color }}>
                    {g.title}
                  </p>
                  <span className="text-[10px] font-semibold text-gray-400">{g.timing}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">{g.note}</p>
              </div>
            ))}
          </div>
        )}

        {monthAgenda.length === 0 ? (
          <p className="mt-3 py-4 text-center text-xs text-gray-400">
            Tidak ada jadwal untuk filter ini pada bulan {calMonth.toLocaleDateString('id-ID', { month: 'long' })}.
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
                  style={isSelected ? { backgroundColor: `${GOLD}14` } : undefined}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: primary?.color ?? NAVY }}
                  >
                    <span className="text-xs font-black leading-none tabular-nums">{c.day}</span>
                    <span className="mt-0.5 text-[9px] font-semibold leading-none opacity-85">
                      {c.date.toLocaleDateString('id-ID', { weekday: 'short' })}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold" style={{ color: NAVY }}>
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
