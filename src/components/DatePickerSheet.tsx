import { CalendarCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { getJavaneseDateInfo, getJavaneseMonthSpan, PASARAN_ORDER } from '../utils/javaneseCalendar';
import { toDateKey } from '../utils/prayerAndHijri';
import { useSheetDrag } from '../utils/sheetDrag';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const MONTH_FMT = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
});

export function DatePickerSheet({
  selected,
  onClose,
  onApply,
  mode = 'past',
  subtitle = 'Kalender Jawa',
}: {
  selected: Date;
  onClose: () => void;
  onApply: (date: Date) => void;
  mode?: 'past' | 'future';
  subtitle?: string;
}) {
  const [picked, setPicked] = useState(selected);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1)
  );
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);
  const pickedKey = toDateKey(picked);
  const sheet = useSheetDrag(true, onClose);

  const pickedJawa = useMemo(() => getJavaneseDateInfo(picked), [picked]);
  const jawaMonthSpan = useMemo(
    () => getJavaneseMonthSpan(viewMonth.getFullYear(), viewMonth.getMonth()),
    [viewMonth]
  );

  const offset = (new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).getDay() + 6) % 7;
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  const isOutOfApplyRange = mode === 'past' ? pickedKey > todayKey : pickedKey < todayKey;

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/45`}
      />
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Kalender Jawa"
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl bg-white p-4 pb-5`}
        style={{ animationDuration: sheet.closing ? undefined : '360ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle & Selected Javanese Date Preview */}
        <div className="shrink-0 cursor-grab touch-none" {...sheet.dragHandlers}>
          <div className="mx-auto h-1.5 w-12 rounded-full bg-gray-300" />
          <div className="mt-3 text-center">
            <p className="text-[11px] font-bold text-gray-500">{subtitle}</p>
            <p className="mt-0.5 text-lg font-black tracking-tight" style={{ color: NAVY }}>
              {pickedKey === todayKey ? 'Hari Ini · ' : ''}
              {pickedJawa.weton}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-gray-600 tabular-nums">
              {FULL_DATE_FMT.format(picked)}
              <span aria-hidden="true"> · </span>
              <span style={{ color: NAVY }}>{pickedJawa.formattedDate}</span>
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
              Wuku {pickedJawa.wuku}
              <span aria-hidden="true"> · </span>
              Neptu {pickedJawa.neptu}
              <span aria-hidden="true"> · </span>
              <span className="font-bold" style={{ color: pickedJawa.theme.bg === '#FACC15' ? '#92400E' : pickedJawa.theme.bg }}>
                Pasaran {pickedJawa.pasaran}
              </span>
            </p>
          </div>
        </div>

        <div className="my-2.5 border-t border-gray-200" />

        {/* Month Navigation */}
        <div className="flex shrink-0 items-center justify-between">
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
            <p className="mt-0.5 text-[11px] font-semibold text-gray-500">{jawaMonthSpan}</p>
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

        {/* Scrollable Calendar Grid + Color Legend */}
        <div className="mt-2.5 flex-1 overflow-y-auto px-0.5 pb-1">
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ahad'].map((d, idx) => (
              <span
                key={d}
                className="pb-1 text-[11px] font-extrabold"
                style={{ color: idx === 6 ? '#FF1E1E' : '#4b5563' }}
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

              const boxShadow = isSelected
                ? '0 0 0 2px #FFFFFF, 0 0 0 4px #0F172A'
                : isToday
                  ? `0 0 0 2px #FFFFFF, 0 0 0 3.5px ${GOLD}`
                  : undefined;

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={isPastBlocked}
                  onClick={() => setPicked(cellDate)}
                  aria-label={`${jawa.weton}, ${dayNum} ${MONTH_FMT.format(viewMonth)}, ${jawa.formattedDate}`}
                  className={`relative flex min-h-[52px] flex-col items-center justify-between rounded-xl px-0.5 py-1.5 transition-transform active:scale-95 ${
                    isSelected ? 'z-10' : ''
                  } ${isPastBlocked ? 'opacity-40' : isFutureBlocked ? 'opacity-75' : ''}`}
                  style={{
                    backgroundColor: jawa.theme.bg,
                    color: jawa.theme.text,
                    boxShadow,
                  }}
                >
                  <div className="flex w-full items-start justify-between px-1">
                    {isSunday ? (
                      <span
                        className="rounded px-1 py-0.5 text-[11px] font-black leading-none tabular-nums"
                        style={{ backgroundColor: 'rgba(255,255,255,0.95)', color: '#FF1E1E' }}
                      >
                        {dayNum}
                      </span>
                    ) : (
                      <span className="text-[12.5px] font-black leading-none tabular-nums">
                        {dayNum}
                      </span>
                    )}
                    <span
                      className="text-[8.5px] font-bold leading-none tabular-nums"
                      style={{ color: jawa.theme.subtext }}
                    >
                      {jawa.javaneseDay}
                    </span>
                  </div>

                  <span className="w-full truncate text-center text-[9px] font-extrabold leading-none tracking-tight">
                    {jawa.pasaran}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Pasaran Color Legend */}
          <div className="mt-3 grid grid-cols-5 gap-1.5 border-t border-gray-100 pt-2.5">
            {PASARAN_ORDER.map((p) => (
              <div
                key={p.name}
                className="flex flex-col items-center rounded-lg px-1 py-1.5 text-center"
                style={{ backgroundColor: p.bg, color: p.text }}
              >
                <span className="text-[10px] font-black leading-tight">{p.name}</span>
                <span
                  className="mt-0.5 text-[9px] font-semibold leading-none tabular-nums"
                  style={{ color: p.subtext }}
                >
                  Neptu {p.neptu}
                </span>
              </div>
            ))}
          </div>

          {isOutOfApplyRange && (
            <p className="mt-2 text-center text-[11px] font-semibold text-amber-700">
              {mode === 'past'
                ? 'Tanggal mendatang hanya untuk pratinjau kalender Jawa. Pilih hari ini atau sebelumnya untuk membuka catatan dzikir.'
                : 'Pilih tanggal mulai dari hari ini atau ke depan.'}
            </p>
          )}
        </div>

        <div className="mt-2 border-t border-gray-200 pt-2.5" />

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
