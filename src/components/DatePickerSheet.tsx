import { Bell, CalendarCheck, ChevronLeft, ChevronRight, Star, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  clearWetonReminder,
  formatWetonName,
  getJavaneseDateInfo,
  getJavaneseMonthSpan,
  getNextWetonOccurrence,
  getWetonNeptu,
  getWetonReminder,
  matchesWeton,
  PASARAN_ORDER,
  saveWetonReminder,
  subscribeWetonReminder,
  type PasaranName,
  type WetonReminderConfig,
} from '../utils/javaneseCalendar';
import { getHijriMonthName, getHijriParts, toDateKey } from '../utils/prayerAndHijri';
import { getMonthHijriSpan } from '../utils/sunnahFasting';
import { useSheetDrag } from '../utils/sheetDrag';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const SHORT_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const MONTH_FMT = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
});

const DAY_PICKER_OPTIONS: Array<{ dayIndex: number; short: string; label: string }> = [
  { dayIndex: 1, short: 'Sen', label: 'Senin' },
  { dayIndex: 2, short: 'Sel', label: 'Selasa' },
  { dayIndex: 3, short: 'Rab', label: 'Rabu' },
  { dayIndex: 4, short: 'Kam', label: 'Kamis' },
  { dayIndex: 5, short: 'Jum', label: 'Jumat' },
  { dayIndex: 6, short: 'Sab', label: 'Sabtu' },
  { dayIndex: 0, short: 'Ahd', label: 'Minggu' },
];

export function DatePickerSheet({
  selected,
  onClose,
  onApply,
  mode = 'past',
  subtitle = 'Kalender Jawa',
  initialOpenWeton = false,
}: {
  selected: Date;
  onClose: () => void;
  onApply: (date: Date) => void;
  mode?: 'past' | 'future';
  subtitle?: string;
  initialOpenWeton?: boolean;
}) {
  const [picked, setPicked] = useState(selected);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1)
  );
  const [wetonConfig, setWetonConfig] = useState<WetonReminderConfig | null>(() =>
    getWetonReminder()
  );
  const [wetonEditorOpen, setWetonEditorOpen] = useState(initialOpenWeton);
  const [draftDay, setDraftDay] = useState<number>(() => wetonConfig?.dayIndex ?? 2);
  const [draftPasaran, setDraftPasaran] = useState<PasaranName>(
    () => wetonConfig?.pasaran ?? 'Kliwon'
  );
  const [draftLead, setDraftLead] = useState<0 | 1 | 3>(() => wetonConfig?.notifyBeforeDays ?? 1);

  useEffect(() => {
    return subscribeWetonReminder(() => {
      const next = getWetonReminder();
      setWetonConfig(next);
      if (next) {
        setDraftDay(next.dayIndex);
        setDraftPasaran(next.pasaran);
        setDraftLead(next.notifyBeforeDays);
      }
    });
  }, []);

  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);
  const pickedKey = toDateKey(picked);
  const sheet = useSheetDrag(true, onClose);

  const pickedJawa = useMemo(() => getJavaneseDateInfo(picked), [picked]);
  const pickedHijri = useMemo(() => {
    const h = getHijriParts(picked);
    return `${h.day} ${getHijriMonthName(h.month)} ${h.year} H`;
  }, [picked]);
  const jawaMonthSpan = useMemo(
    () => getJavaneseMonthSpan(viewMonth.getFullYear(), viewMonth.getMonth()),
    [viewMonth]
  );
  const hijriMonthSpan = useMemo(
    () => getMonthHijriSpan(viewMonth.getFullYear(), viewMonth.getMonth()),
    [viewMonth]
  );

  const nextSavedWeton = useMemo(() => {
    if (!wetonConfig) return null;
    return getNextWetonOccurrence(wetonConfig.dayIndex, wetonConfig.pasaran, today);
  }, [wetonConfig, today]);

  const draftNextWeton = useMemo(
    () => getNextWetonOccurrence(draftDay, draftPasaran, today),
    [draftDay, draftPasaran, today]
  );

  const calendarSlots = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const trailingCount = (7 - ((firstDow + daysInMonth) % 7)) % 7;

    const slots: Array<{ date: Date; dayNum: number; isCurrentMonth: boolean }> = [];
    for (let i = firstDow - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      slots.push({ date: new Date(year, month - 1, d), dayNum: d, isCurrentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      slots.push({ date: new Date(year, month, d), dayNum: d, isCurrentMonth: true });
    }
    for (let d = 1; d <= trailingCount; d++) {
      slots.push({ date: new Date(year, month + 1, d), dayNum: d, isCurrentMonth: false });
    }
    return slots;
  }, [viewMonth]);

  const isOutOfApplyRange = mode === 'past' ? pickedKey > todayKey : pickedKey < todayKey;

  const handleSaveWeton = () => {
    saveWetonReminder({
      enabled: true,
      dayIndex: draftDay,
      pasaran: draftPasaran,
      notifyBeforeDays: draftLead,
    });
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
    navigator.vibrate?.([20, 40, 20]);
    setWetonEditorOpen(false);
    showToast(
      'Pengingat Weton Disimpan',
      `${formatWetonName(draftDay, draftPasaran)} · berikutnya ${
        draftNextWeton.daysAhead === 0
          ? 'Hari Ini'
          : draftNextWeton.daysAhead === 1
            ? 'Besok'
            : `${draftNextWeton.daysAhead} hari lagi`
      }.`,
      2600
    );
  };

  const handleDeleteWeton = () => {
    clearWetonReminder();
    setWetonEditorOpen(false);
    showToast('Pengingat Weton Dihapus', 'Pengingat weton dinonaktifkan.', 2000);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40 backdrop-blur-[1px]`}
      />
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Kalender Jawa"
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-3xl bg-white p-4 pb-5`}
        style={{ animationDuration: sheet.closing ? undefined : '360ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle & Selected Date Summary */}
        <div className="shrink-0 cursor-grab touch-none" {...sheet.dragHandlers}>
          <div className="mx-auto h-1.5 w-12 rounded-full bg-gray-200" />
          <div className="mt-2.5 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-gray-500">{subtitle}</p>
              <p className="mt-0.5 text-lg font-black tracking-tight" style={{ color: NAVY }}>
                {pickedKey === todayKey ? 'Hari Ini · ' : ''}
                {pickedJawa.weton}
              </p>
              <p className="mt-0.5 text-xs font-medium text-gray-600 tabular-nums">
                {FULL_DATE_FMT.format(picked)}
                <span aria-hidden="true"> · </span>
                <span className="font-semibold text-gray-800">{pickedJawa.formattedDate}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500 tabular-nums">
                {pickedHijri}
                <span aria-hidden="true"> · </span>
                Wuku {pickedJawa.wuku}
                <span aria-hidden="true"> · </span>
                Neptu {pickedJawa.neptu}
              </p>
            </div>
            <button
              type="button"
              onClick={sheet.close}
              aria-label="Tutup kalender"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-gray-400 active:bg-gray-100"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Top Emerald Shield + Golden Month Ribbon + Hijri/Jawa Banner */}
        <div className="mt-2.5 flex shrink-0 items-stretch overflow-hidden rounded-xl border border-emerald-900/10 bg-[#F8FAFC] shadow-xs">
          {/* Left Emerald Shield Badge (2-digit month number) */}
          <div
            className="flex w-10 shrink-0 flex-col items-center justify-center pb-1.5 pt-1 text-center"
            style={{
              background: 'linear-gradient(180deg, #065F33 0%, #044D29 100%)',
              clipPath: 'polygon(0 0, 100% 0, 100% 82%, 50% 100%, 0 82%)',
            }}
          >
            <span className="text-[17px] font-black leading-none tracking-tight text-[#FFD426] tabular-nums">
              {String(viewMonth.getMonth() + 1).padStart(2, '0')}
            </span>
          </div>

          {/* Center Golden Ribbon with Month/Year + Navigation */}
          <div
            className="flex min-w-0 flex-[1.3] items-center justify-between gap-0.5 rounded-br-2xl px-1 py-2"
            style={{
              background: 'linear-gradient(180deg, #FFD633 0%, #F59E0B 100%)',
            }}
          >
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 text-[#111827] transition-transform active:scale-90"
            >
              <ChevronLeft size={16} strokeWidth={2.5} />
            </button>
            <p className="truncate text-center text-[12px] font-black tracking-tight text-[#111827]">
              {MONTH_FMT.format(viewMonth).toUpperCase()}
            </p>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 text-[#111827] transition-transform active:scale-90"
            >
              <ChevronRight size={16} strokeWidth={2.5} />
            </button>
          </div>

          {/* Right Emerald Hijri & Jawa Month Span Banner */}
          <div
            className="flex min-w-0 flex-1 flex-col justify-center px-2 py-1 text-center text-white"
            style={{
              background: 'linear-gradient(135deg, #068A47 0%, #046835 100%)',
            }}
          >
            <p className="truncate text-[7.5px] font-extrabold tracking-wide text-white/95">
              {hijriMonthSpan.replace(/\s*H$/, '').toUpperCase()}
            </p>
            <div className="my-0.5 h-px w-full bg-white/30" />
            <p className="truncate text-[7.5px] font-bold tracking-wide text-amber-100">
              {jawaMonthSpan.toUpperCase()}
            </p>
          </div>
        </div>

        {/* Scrollable White Calendar Canvas & Pengingat Weton */}
        <div className="mt-2.5 flex-1 overflow-y-auto px-0.5 pb-1">
          {/* Colored Pill Weekday Headers (Sunday-first) */}
          <div className="grid grid-cols-7 gap-1">
            {[
              { label: 'Minggu', type: 'red' as const },
              { label: 'Senin', type: 'gold' as const },
              { label: 'Selasa', type: 'gold' as const },
              { label: 'Rabu', type: 'gold' as const },
              { label: 'Kamis', type: 'gold' as const },
              { label: 'Jumat', type: 'green' as const },
              { label: 'Sabtu', type: 'gold' as const },
            ].map((day) => {
              const pillStyle =
                day.type === 'red'
                  ? {
                      background: 'linear-gradient(180deg, #EF2323 0%, #B91C1C 100%)',
                      color: '#FFFFFF',
                    }
                  : day.type === 'green'
                    ? {
                        background: 'linear-gradient(180deg, #068A47 0%, #046332 100%)',
                        color: '#FFFFFF',
                      }
                    : {
                        background: 'linear-gradient(180deg, #FFD43B 0%, #F59E0B 100%)',
                        color: '#111827',
                      };
              return (
                <span
                  key={day.label}
                  className="truncate rounded-full py-1 text-center text-[9px] font-extrabold tracking-tight shadow-2xs"
                  style={pillStyle}
                >
                  {day.label}
                </span>
              );
            })}
          </div>

          {/* Open White Calendar Grid */}
          <div className="mt-2 grid grid-cols-7 gap-x-0.5 gap-y-1.5 rounded-2xl bg-white py-1 text-center">
            {calendarSlots.map(({ date: cellDate, dayNum, isCurrentMonth }) => {
              const cellKey = toDateKey(cellDate);
              const dow = cellDate.getDay();
              const isSunday = dow === 0;
              const isFriday = dow === 5;
              const isSelected = cellKey === pickedKey;
              const isToday = cellKey === todayKey;
              const isFutureBlocked = mode === 'past' && cellKey > todayKey;
              const isPastBlocked = mode === 'future' && cellKey < todayKey;
              const jawa = getJavaneseDateInfo(cellDate);
              const isWetonDay =
                isCurrentMonth &&
                wetonConfig !== null &&
                matchesWeton(cellDate, wetonConfig.dayIndex, wetonConfig.pasaran);

              if (!isCurrentMonth) {
                return (
                  <button
                    key={cellKey}
                    type="button"
                    disabled={isPastBlocked}
                    onClick={() => {
                      setPicked(cellDate);
                      setViewMonth(new Date(cellDate.getFullYear(), cellDate.getMonth(), 1));
                    }}
                    className="flex min-h-[44px] flex-col items-center justify-center rounded-lg text-gray-300 transition-colors hover:bg-gray-50 active:scale-95 disabled:opacity-40"
                  >
                    <span className="text-[16px] font-bold leading-none tabular-nums">
                      {dayNum}
                    </span>
                  </button>
                );
              }

              const mainColor = isSunday
                ? '#DC2626'
                : isFriday
                  ? '#058743'
                  : '#1F2937';

              const subColor = isSunday
                ? '#DC2626'
                : isFriday
                  ? '#058743'
                  : '#4B5563';

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={isPastBlocked}
                  onClick={() => setPicked(cellDate)}
                  aria-label={`${jawa.weton}, ${dayNum} ${MONTH_FMT.format(viewMonth)}, ${jawa.formattedDate}${isWetonDay ? ', Hari Weton Anda' : ''}`}
                  className={`relative flex min-h-[46px] flex-col items-center justify-center rounded-xl px-0.5 py-1 transition-all active:scale-95 ${
                    isSelected
                      ? 'z-10 bg-amber-50 ring-2 ring-[#058743]'
                      : isToday
                        ? 'bg-emerald-50/70 ring-1 ring-[#058743]/50'
                        : isWetonDay
                          ? 'bg-amber-50/50 ring-1 ring-amber-400'
                          : 'hover:bg-gray-50'
                  } ${isPastBlocked ? 'opacity-35' : isFutureBlocked ? 'opacity-70' : ''}`}
                >
                  {isWetonDay && (
                    <Star
                      size={8}
                      strokeWidth={2}
                      className="absolute right-1 top-1 shrink-0 fill-amber-400 text-amber-600"
                    />
                  )}
                  <span
                    className="text-[18px] font-black leading-none tabular-nums"
                    style={{ color: mainColor }}
                  >
                    {dayNum}
                  </span>
                  <span
                    className="mt-0.5 w-full truncate text-center text-[7.5px] font-bold uppercase leading-none tracking-tight tabular-nums"
                    style={{ color: subColor }}
                  >
                    {jawa.javaneseDay} {jawa.pasaran}
                  </span>
                </button>
              );
            })}
          </div>

          {isOutOfApplyRange && (
            <p className="mt-2 text-center text-[11px] font-semibold text-amber-700">
              {mode === 'past'
                ? 'Tanggal mendatang hanya untuk pratinjau kalender Jawa. Pilih hari ini atau sebelumnya untuk membuka catatan dzikir.'
                : 'Pilih tanggal mulai dari hari ini atau ke depan.'}
            </p>
          )}

          {/* Pengingat Weton Bar / Editor (di bawah kalender) */}
          <div className="mt-3">
            {!wetonEditorOpen ? (
              <button
                type="button"
                onClick={() => setWetonEditorOpen(true)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-3.5 py-2 text-left transition-colors active:bg-amber-100/70"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Bell size={16} strokeWidth={1.75} className="shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    {wetonConfig && nextSavedWeton ? (
                      <>
                        <p className="truncate text-xs font-extrabold" style={{ color: NAVY }}>
                          Pengingat Weton: {formatWetonName(wetonConfig.dayIndex, wetonConfig.pasaran)}
                        </p>
                        <p className="truncate text-[10.5px] font-medium text-amber-800 tabular-nums">
                          {nextSavedWeton.daysAhead === 0
                            ? 'Hari Ini weton Anda'
                            : nextSavedWeton.daysAhead === 1
                              ? 'Besok · hari weton Anda'
                              : `${nextSavedWeton.daysAhead} hari lagi (${SHORT_DATE_FMT.format(nextSavedWeton.date)})`}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="truncate text-xs font-extrabold" style={{ color: NAVY }}>
                          Pengingat Weton
                        </p>
                        <p className="truncate text-[10.5px] text-gray-600">
                          Ketuk untuk pasang hari kelahiran, misal Selasa Kliwon
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-extrabold text-amber-700">
                  {wetonConfig ? 'Ubah' : 'Atur →'}
                </span>
              </button>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: NAVY }}>
                    <Bell size={15} strokeWidth={1.75} className="text-amber-600" />
                    Pengingat Weton
                  </p>
                  <button
                    type="button"
                    onClick={() => setWetonEditorOpen(false)}
                    className="text-[11px] font-bold text-gray-500"
                  >
                    Tutup
                  </button>
                </div>

                <p className="mt-2 text-[10.5px] font-bold text-gray-600">1. Pilih Hari Lahir</p>
                <div className="mt-1 grid grid-cols-7 gap-1">
                  {DAY_PICKER_OPTIONS.map((opt) => {
                    const active = draftDay === opt.dayIndex;
                    return (
                      <button
                        key={opt.dayIndex}
                        type="button"
                        onClick={() => setDraftDay(opt.dayIndex)}
                        className="min-h-[36px] rounded-lg border text-[11px] font-extrabold transition-colors"
                        style={
                          active
                            ? { backgroundColor: NAVY, borderColor: NAVY, color: '#FFFFFF' }
                            : { backgroundColor: '#FFFFFF', borderColor: '#E5E7EB', color: '#374151' }
                        }
                      >
                        {opt.short}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-2 text-[10.5px] font-bold text-gray-600">2. Pilih Pasaran</p>
                <div className="mt-1 grid grid-cols-5 gap-1">
                  {PASARAN_ORDER.map((p) => {
                    const active = draftPasaran === p.name;
                    return (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => setDraftPasaran(p.name)}
                        className="min-h-[36px] rounded-lg border px-1 text-[11px] font-extrabold transition-all"
                        style={{
                          backgroundColor: p.bg,
                          borderColor: active ? p.accent : p.border,
                          color: p.text,
                          boxShadow: active ? `0 0 0 1.5px ${p.accent}` : undefined,
                        }}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-gray-600">Ingatkan</span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-gray-200 bg-white p-0.5">
                    {[
                      { val: 0 as const, label: 'Hari H' },
                      { val: 1 as const, label: 'H-1' },
                      { val: 3 as const, label: 'H-3' },
                    ].map((opt) => {
                      const active = draftLead === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setDraftLead(opt.val)}
                          className="rounded-md px-2.5 py-1 text-[10.5px] font-bold transition-colors"
                          style={
                            active
                              ? { backgroundColor: NAVY, color: '#FFFFFF' }
                              : { color: '#4B5563' }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-2 text-[11px] font-semibold text-gray-700 tabular-nums">
                  Pilihan:{' '}
                  <strong style={{ color: NAVY }}>
                    {formatWetonName(draftDay, draftPasaran)}
                  </strong>{' '}
                  (Neptu {getWetonNeptu(draftDay, draftPasaran)}) ·{' '}
                  <span className="text-emerald-700">
                    {draftNextWeton.daysAhead === 0
                      ? 'Hari ini!'
                      : draftNextWeton.daysAhead === 1
                        ? 'Besok'
                        : `${draftNextWeton.daysAhead} hari lagi (${SHORT_DATE_FMT.format(draftNextWeton.date)})`}
                  </span>
                </p>

                <div className="mt-2.5 flex items-center gap-2">
                  {wetonConfig && (
                    <button
                      type="button"
                      onClick={handleDeleteWeton}
                      className="flex min-h-[40px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-bold text-red-600"
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                      Hapus
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveWeton}
                    className="min-h-[40px] flex-1 rounded-xl px-4 text-xs font-extrabold text-white shadow-xs active:scale-[0.99]"
                    style={{ backgroundColor: NAVY }}
                  >
                    Simpan Pengingat Weton
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-2 border-t border-gray-100 pt-2.5" />

        {/* Footer Buttons */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onApply(new Date())}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gray-100 px-3.5 py-2 text-xs font-extrabold active:scale-95"
            style={{ color: NAVY }}
          >
            <CalendarCheck size={16} strokeWidth={1.75} />
            Hari Ini
          </button>
          <span className="flex-1" />
          <button
            type="button"
            disabled={isOutOfApplyRange}
            onClick={() => onApply(picked)}
            className="min-h-[44px] rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm active:scale-95 disabled:opacity-45"
            style={{ backgroundColor: NAVY }}
          >
            Konfirmasi
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
