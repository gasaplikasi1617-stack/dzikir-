import { CalendarCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { NAVY } from '../data/dzikirMeta';
import { toDateKey } from '../utils/prayerAndHijri';
import { useSheetDrag } from '../utils/sheetDrag';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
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
  subtitle = 'Harian',
}: {
  selected: Date;
  onClose: () => void;
  onApply: (date: Date) => void;
  mode?: 'past' | 'future';
  subtitle?: string;
}) {
  const [picked, setPicked] = useState(selected);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth())
  );
  const todayKey = toDateKey(new Date());
  const sheet = useSheetDrag(true, onClose);

  const offset = (new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).getDay() + 6) % 7;
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40`}
      />
      <div
        ref={sheet.panelRef}
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[75%] flex-col rounded-t-2xl bg-white p-5`}
        style={{ animationDuration: sheet.closing ? undefined : '420ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cursor-grab touch-none" {...sheet.dragHandlers}>
          <div className="mx-auto h-2 w-[100px] rounded-md bg-gray-300" />
          <p className="mt-4 text-center text-base font-bold text-gray-900">
            {toDateKey(picked) === todayKey ? 'Hari ini' : FULL_DATE_FMT.format(picked)}
          </p>
          <p className="mt-0.5 text-center text-sm text-gray-500">{subtitle}</p>
        </div>

        <div className="mt-2 border-t border-dashed border-gray-400" />

        <div className="mt-1 flex items-center justify-between px-2">
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            className="p-2"
            onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1))}
          >
            <ChevronLeft size={21} strokeWidth={1.75} />
          </button>
          <span className="text-base font-semibold text-gray-900">
            {MONTH_FMT.format(viewMonth)}
          </span>
          <button
            type="button"
            aria-label="Bulan berikutnya"
            className="p-2"
            onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1))}
          >
            <ChevronRight size={21} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-1 grid grid-cols-7 text-center">
          {['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'AHA'].map((d, idx) => (
            <span
              key={d}
              className="text-xs font-bold"
              style={{ color: idx === 6 ? '#FF1E1E' : '#1f2937' }}
            >
              {d}
            </span>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1 overflow-y-auto">
          {Array.from({ length: 42 }, (_, idx) => {
            const dayNum = idx - offset + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
              return <span key={idx} className="aspect-square" />;
            }
            const cellDate = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), dayNum);
            const cellKey = toDateKey(cellDate);
            const isSunday = cellDate.getDay() === 0;
            const isSelected = cellKey === toDateKey(picked);
            const isToday = cellKey === todayKey;
            const disabled = mode === 'future' ? cellKey < todayKey : cellKey > todayKey;

            return (
              <button
                key={idx}
                type="button"
                disabled={disabled}
                onClick={() => setPicked(cellDate)}
                className="flex aspect-square items-center justify-center rounded-lg text-sm font-bold"
                style={{
                  backgroundColor: disabled
                    ? '#e5e7eb'
                    : isSelected
                      ? NAVY
                      : isToday
                        ? 'rgba(30,58,95,0.2)'
                        : '#f3f4f6',
                  border: `1px solid ${isSelected ? NAVY : '#d1d5db'}`,
                  color: disabled
                    ? isSunday
                      ? '#FCA5A5'
                      : '#9ca3af'
                    : isSelected
                      ? '#fff'
                      : isSunday
                        ? '#FF1E1E'
                        : isToday
                          ? NAVY
                          : '#1f2937',
                }}
              >
                {dayNum}
              </button>
            );
          })}
        </div>

        <div className="mt-3 border-t border-dashed border-gray-400" />

        <div className="mt-2 flex items-center">
          <button
            type="button"
            onClick={() => onApply(new Date())}
            className="flex items-center gap-1.5 px-2 py-2 text-sm font-medium"
            style={{ color: NAVY }}
          >
            <CalendarCheck size={17} strokeWidth={1.75} />
            Hari Ini
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => onApply(picked)}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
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
