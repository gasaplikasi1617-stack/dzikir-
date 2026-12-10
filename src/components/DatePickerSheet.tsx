import { Bell, CalendarCheck, ChevronLeft, ChevronRight, Star, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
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
import { toDateKey } from '../utils/prayerAndHijri';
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
  const jawaMonthSpan = useMemo(
    () => getJavaneseMonthSpan(viewMonth.getFullYear(), viewMonth.getMonth()),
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

  const offset = (new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).getDay() + 6) % 7;
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();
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
      'Pengingat Puasa Weton Disimpan',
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
    showToast('Pengingat Weton Dihapus', 'Pengingat puasa weton dinonaktifkan.', 2000);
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
                Wuku {pickedJawa.wuku}
                <span aria-hidden="true"> · </span>
                Neptu {pickedJawa.neptu}
                <span aria-hidden="true"> · </span>
                <span className="font-bold" style={{ color: pickedJawa.theme.subtext }}>
                  Pasaran {pickedJawa.pasaran}
                </span>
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

        {/* Pengingat Puasa Weton Bar / Editor */}
        <div className="mt-2.5 shrink-0">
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
                        Puasa Weton: {formatWetonName(wetonConfig.dayIndex, wetonConfig.pasaran)}
                      </p>
                      <p className="truncate text-[10.5px] font-medium text-amber-800 tabular-nums">
                        {nextSavedWeton.daysAhead === 0
                          ? 'Hari Ini waktunya puasa weton'
                          : nextSavedWeton.daysAhead === 1
                            ? 'Besok · persiapkan sahur nanti malam'
                            : `${nextSavedWeton.daysAhead} hari lagi (${SHORT_DATE_FMT.format(nextSavedWeton.date)})`}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="truncate text-xs font-extrabold" style={{ color: NAVY }}>
                        Atur Pengingat Puasa Weton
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
                  Pengingat Puasa Weton (Kelahiran)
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
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-white p-0.5 border border-gray-200">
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

        {/* Month Navigation */}
        <div className="mt-3 flex shrink-0 items-center justify-between">
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-gray-100 text-gray-700 active:scale-95"
          >
            <ChevronLeft size={20} strokeWidth={1.75} />
          </button>
          <div className="text-center">
            <p className="text-sm font-extrabold leading-tight" style={{ color: NAVY }}>
              {MONTH_FMT.format(viewMonth)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-gray-500">{jawaMonthSpan}</p>
          </div>
          <button
            type="button"
            aria-label="Bulan berikutnya"
            onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-gray-100 text-gray-700 active:scale-95"
          >
            <ChevronRight size={20} strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Airy Bright Javanese Calendar Grid */}
        <div className="mt-2 flex-1 overflow-y-auto px-0.5 pb-1">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ahad'].map((d, idx) => (
              <span
                key={d}
                className="pb-1 text-[11px] font-extrabold"
                style={{ color: idx === 6 ? '#FF1E1E' : '#64748b' }}
              >
                {d}
              </span>
            ))}

            {Array.from({ length: offset }, (_, idx) => (
              <span key={`pad-${idx}`} />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const cellDate = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), dayNum);
              const cellKey = toDateKey(cellDate);
              const isSunday = cellDate.getDay() === 0;
              const isSelected = cellKey === pickedKey;
              const isToday = cellKey === todayKey;
              const isFutureBlocked = mode === 'past' && cellKey > todayKey;
              const isPastBlocked = mode === 'future' && cellKey < todayKey;
              const jawa = getJavaneseDateInfo(cellDate);
              const isWetonDay =
                wetonConfig !== null &&
                matchesWeton(cellDate, wetonConfig.dayIndex, wetonConfig.pasaran);

              const ringShadow = isSelected
                ? `0 0 0 2px ${NAVY}, 0 4px 10px -2px rgba(30,58,95,0.22)`
                : isWetonDay
                  ? `0 0 0 2px #F59E0B`
                  : isToday
                    ? `0 0 0 2px ${GOLD}`
                    : undefined;

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={isPastBlocked}
                  onClick={() => setPicked(cellDate)}
                  aria-label={`${jawa.weton}, ${dayNum} ${MONTH_FMT.format(viewMonth)}, ${jawa.formattedDate}${isWetonDay ? ', Hari Weton Anda' : ''}`}
                  className={`relative flex min-h-[54px] flex-col justify-between rounded-xl px-1 py-1.5 transition-all active:scale-95 ${
                    isSelected ? 'z-10' : ''
                  } ${isPastBlocked ? 'opacity-40' : isFutureBlocked ? 'opacity-80' : ''}`}
                  style={{
                    backgroundColor: jawa.theme.bg,
                    border: `1px solid ${isSelected ? NAVY : isWetonDay ? '#F59E0B' : jawa.theme.border}`,
                    boxShadow: ringShadow,
                  }}
                >
                  {/* Top accent bar */}
                  <span
                    className="mx-auto h-0.5 w-6 rounded-full"
                    style={{ backgroundColor: isWetonDay ? '#F59E0B' : jawa.theme.accent }}
                  />

                  <div className="flex w-full items-center justify-between px-0.5">
                    <span
                      className="text-[13px] font-black leading-none tabular-nums"
                      style={{ color: isSunday ? '#FF1E1E' : jawa.theme.text }}
                    >
                      {dayNum}
                    </span>
                    {isWetonDay ? (
                      <Star
                        size={10}
                        strokeWidth={2}
                        className="shrink-0 fill-amber-400 text-amber-600"
                      />
                    ) : (
                      <span
                        className="text-[8.5px] font-semibold leading-none tabular-nums opacity-70"
                        style={{ color: jawa.theme.text }}
                      >
                        {jawa.javaneseDay}
                      </span>
                    )}
                  </div>

                  <span
                    className="w-full truncate text-center text-[9px] font-bold leading-none tracking-tight"
                    style={{ color: jawa.theme.subtext }}
                  >
                    {jawa.pasaran}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Airy Soft-Tinted Pasaran Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-gray-100 pt-2.5">
            {PASARAN_ORDER.map((p) => (
              <div key={p.name} className="flex items-center gap-1.5 text-[10.5px]">
                <span
                  className="h-3 w-3 rounded-[4px] border"
                  style={{ backgroundColor: p.bg, borderColor: p.accent }}
                />
                <span className="font-bold text-gray-700">{p.name}</span>
                <span className="text-gray-400 tabular-nums">({p.neptu})</span>
              </div>
            ))}
            {wetonConfig && (
              <div className="flex items-center gap-1 text-[10.5px] font-bold text-amber-700">
                <Star size={11} strokeWidth={2} className="fill-amber-400 text-amber-600" />
                <span>Weton</span>
              </div>
            )}
          </div>

          {isOutOfApplyRange && (
            <p className="mt-2 text-center text-[11px] font-semibold text-amber-700">
              {mode === 'past'
                ? 'Tanggal mendatang hanya untuk pratinjau kalender Jawa. Pilih hari ini atau sebelumnya untuk membuka catatan dzikir.'
                : 'Pilih tanggal mulai dari hari ini atau ke depan.'}
            </p>
          )}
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
