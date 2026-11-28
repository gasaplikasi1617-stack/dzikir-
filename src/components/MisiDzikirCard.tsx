import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GOLD, MISI_DZIKIR_CONFIG, NAVY } from '../data/dzikirMeta';
import {
  cancelDzikirChallenge,
  getChallengeDayIndex,
  getDzikirChallenge,
  registerDzikirChallenge,
  showToast,
  syncDzikirChallenge,
  updateDzikirChallengeDuration,
  type DzikirChallenge,
} from '../utils/dzikirStorage';
import { toDateKey } from '../utils/prayerAndHijri';
import { useSheetDrag } from '../utils/sheetDrag';
import { DatePickerSheet } from './DatePickerSheet';

const DURATIONS = [7, 14, 30];
const SHORT_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
});
const LONG_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function MisiDzikirCard({
  title = 'Misi Dzikir',
  note = 'Check-in otomatis saat dzikir pagi & petang hari itu tuntas.',
  refreshKey,
  className = '',
}: {
  title?: string;
  note?: string;
  refreshKey?: string;
  className?: string;
}) {
  const [challenge, setChallenge] = useState<DzikirChallenge | null>(() => getDzikirChallenge());
  const [showRegister, setShowRegister] = useState(false);
  const [showEditDur, setShowEditDur] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const durSheet = useSheetDrag(showEditDur, () => setShowEditDur(false));

  useEffect(() => {
    const { challenge: synced, newToday } = syncDzikirChallenge();
    setChallenge(synced);
    if (newToday) {
      showToast('Alhamdulillah', `Hari ke-${newToday} tantangan tercatat selesai!`, 2500);
    }
  }, [refreshKey]);

  const handleRegister = (duration: number, startDate: Date) => {
    registerDzikirChallenge(duration, startDate);
    setShowRegister(false);
    const isToday = toDateKey(startDate) === toDateKey(new Date());
    showToast(
      'Pendaftaran Tercatat',
      isToday
        ? `Bismillah, misi ${duration} hari dimulai hari ini!`
        : `Misi dimulai ${LONG_DATE_FMT.format(startDate)}. Bismillah!`,
      3000
    );
    setChallenge(syncDzikirChallenge().challenge);
  };

  const handleDurationChange = (duration: number) => {
    setChallenge(updateDzikirChallengeDuration(duration));
    durSheet.close();
    showToast('Durasi Diubah', `Durasi diubah menjadi ${duration} hari.`);
  };

  const handleCancel = () => {
    if (!confirmCancel) {
      setConfirmCancel(true);
      window.setTimeout(() => setConfirmCancel(false), 2500);
      return;
    }
    cancelDzikirChallenge();
    setChallenge(null);
    setConfirmCancel(false);
    showToast('Pendaftaran Dibatalkan', 'Kamu bisa mendaftar lagi kapan saja.');
  };

  const dayIdx = challenge ? getChallengeDayIndex(challenge) : 0;
  const doneCount = challenge ? challenge.daily.filter(Boolean).length : 0;
  const isUpcoming = challenge ? dayIdx < 0 : false;
  const isFinished = challenge ? dayIdx >= challenge.duration : false;

  return (
    <>
      <div
        className={`rounded-2xl p-4 text-white shadow-sm ${className}`}
        style={{ background: 'linear-gradient(135deg, #2E5580, #1E3A5F)' }}
      >
        {challenge && isUpcoming ? (
          <>
            <div className="flex items-center text-[13px]">
              <i className="ri-flag-fill" style={{ fontSize: 16, color: GOLD }} />
              <span className="ml-1.5 font-bold">
                {title} {challenge.duration} Hari
              </span>
              <span className="flex-1" />
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: 'rgba(232,185,48,0.2)', color: GOLD }}
              >
                Terdaftar
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold">
              Dimulai {SHORT_DATE_FMT.format(new Date(challenge.startMs))}
              <span className="ml-1.5 font-bold" style={{ color: GOLD }}>
                · {-dayIdx} hari lagi
              </span>
            </p>
            <p className="mt-1 text-[11px] leading-snug text-white/60">
              Siapkan dirimu — check-in berjalan otomatis dari catatan harianmu.
            </p>
            <button
              type="button"
              onClick={handleCancel}
              className="mt-3 w-full rounded-xl py-2 text-xs font-bold"
              style={{
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: confirmCancel ? '#FCA5A5' : '#fff',
              }}
            >
              {confirmCancel ? 'Yakin batalkan? Ketuk sekali lagi' : 'Batalkan Pendaftaran'}
            </button>
          </>
        ) : challenge ? (
          <>
            <div className="flex items-center text-[13px]">
              <i className="ri-flag-fill" style={{ fontSize: 16, color: GOLD }} />
              <span className="ml-1.5 font-bold">
                {title} {challenge.duration} Hari
              </span>
              <span className="flex-1" />
              <span className="font-bold" style={{ color: GOLD }}>
                {doneCount}/{challenge.duration} hari
              </span>
            </div>

            <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
              {challenge.daily.map((done, idx) => (
                <span
                  key={idx}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold"
                  style={{
                    backgroundColor: done ? GOLD : 'rgba(255,255,255,0.12)',
                    border:
                      idx === dayIdx ? `2px solid ${GOLD}` : '1px solid rgba(255,255,255,0.25)',
                    color: done ? NAVY : '#fff',
                  }}
                >
                  {idx + 1}
                </span>
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-white/70">
              <span>{SHORT_DATE_FMT.format(new Date(challenge.startMs))}</span>
              {!isFinished && (
                <button
                  type="button"
                  onClick={() => setShowEditDur(true)}
                  className="flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-white"
                  style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}
                >
                  <i className="ri-calendar-event-line" style={{ fontSize: 12 }} />
                  Ubah Durasi
                </button>
              )}
              <span>
                {SHORT_DATE_FMT.format(
                  new Date(challenge.startMs + (challenge.duration - 1) * 864e5)
                )}
              </span>
            </div>

            {isFinished ? (
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold"
                style={{ backgroundColor: GOLD, color: NAVY }}
              >
                <i className="ri-restart-line" style={{ fontSize: 18 }} />
                Misi selesai · Daftar Lagi
              </button>
            ) : (
              <p className="mt-2 text-[11px] leading-snug text-white/60">{note}</p>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center text-[13px]">
              <i className="ri-flag-fill" style={{ fontSize: 16, color: GOLD }} />
              <span className="ml-1.5 font-bold">{title}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-white/70">{note}</p>
            <button
              type="button"
              onClick={() => setShowRegister(true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
              style={{ backgroundColor: GOLD, color: NAVY }}
            >
              <i className="ri-flag-line" style={{ fontSize: 18 }} />
              Daftar {title}
            </button>
          </>
        )}
      </div>

      {showRegister && (
        <MisiRegisterSheet
          title={title}
          onRegister={handleRegister}
          onClose={() => setShowRegister(false)}
        />
      )}

      {showEditDur &&
        createPortal(
          <div className="fixed inset-0 z-50" onClick={durSheet.close}>
            <div
              className={`${durSheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40`}
            />
            <div
              ref={durSheet.panelRef}
              className={`${durSheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 mx-auto max-w-[430px] rounded-t-[24px] bg-white p-5 pb-8`}
              style={{ animationDuration: durSheet.closing ? undefined : '420ms' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="cursor-grab touch-none" {...durSheet.dragHandlers}>
                <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
                <div className="mt-4 flex flex-col items-center">
                  <i className="ri-flag-2-fill" style={{ fontSize: 32, color: NAVY }} />
                  <p className="mt-2 text-lg font-bold" style={{ color: NAVY }}>
                    Ubah Durasi Tantangan
                  </p>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDurationChange(d)}
                    className="mx-auto block w-[70%] rounded-xl py-2.5 text-base font-semibold text-white shadow"
                    style={{ backgroundColor: challenge?.duration === d ? '#9ca3af' : NAVY }}
                  >
                    {d} hari
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

function MisiRegisterSheet({
  title,
  onRegister,
  onClose,
}: {
  title: string;
  onRegister: (duration: number, startDate: Date) => void;
  onClose: () => void;
}) {
  const [duration, setDuration] = useState(7);
  const [startDate, setStartDate] = useState(() => new Date());
  const [checks, setChecks] = useState(() => MISI_DZIKIR_CONFIG.checklist.map(() => false));
  const [showDatePicker, setShowDatePicker] = useState(false);

  const allChecked = checks.every(Boolean);
  const isToday = toDateKey(startDate) === toDateKey(new Date());
  const sheet = useSheetDrag(true, onClose);

  return createPortal(
    <div className="fixed inset-0 z-50" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/40`}
      />
      <div
        ref={sheet.panelRef}
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 mx-auto flex max-h-[88%] max-w-[430px] flex-col rounded-t-[24px] bg-white`}
        style={{ animationDuration: sheet.closing ? undefined : '420ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cursor-grab touch-none px-5 pt-3" {...sheet.dragHandlers}>
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
          <div className="mt-3 flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: `${GOLD}26` }}
            >
              <i className="ri-flag-2-fill" style={{ fontSize: 24, color: NAVY }} />
            </span>
            <div>
              <p className="text-base font-bold" style={{ color: NAVY }}>
                Pendaftaran {title}
              </p>
              <p className="text-[11px] text-gray-500">
                Niatkan karena Allah, mulai dari yang ringan tapi rutin.
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-7">
          <div className="mt-4 rounded-xl bg-gray-50 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
              Aturan Tantangan
            </p>
            <ul className="mt-1.5 space-y-1">
              {MISI_DZIKIR_CONFIG.rules.map((rule) => (
                <li key={rule} className="flex gap-1.5 text-xs leading-snug text-gray-600">
                  <i
                    className="ri-checkbox-circle-line mt-px shrink-0"
                    style={{ fontSize: 13, color: NAVY }}
                  />
                  {rule}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-gray-400">Durasi</p>
          <div className="mt-1.5 flex gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                className="flex-1 rounded-xl py-2.5 text-sm font-bold"
                style={{
                  backgroundColor: duration === d ? NAVY : '#f3f4f6',
                  color: duration === d ? '#fff' : '#4b5563',
                }}
              >
                {d} hari
              </button>
            ))}
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-gray-400">
            Mulai Tanggal
          </p>
          <button
            type="button"
            onClick={() => setShowDatePicker(true)}
            className="mt-1.5 flex w-full items-center gap-2 rounded-xl bg-gray-100 px-3 py-3 text-left"
          >
            <i className="ri-calendar-event-line" style={{ fontSize: 18, color: NAVY }} />
            <span className="flex-1 text-sm font-semibold text-gray-800">
              {isToday ? 'Hari ini' : LONG_DATE_FMT.format(startDate)}
            </span>
            <i className="ri-arrow-down-s-line text-gray-400" style={{ fontSize: 18 }} />
          </button>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-gray-400">
            Pernyataan Kesiapan
          </p>
          <div className="mt-1.5 space-y-2">
            {MISI_DZIKIR_CONFIG.checklist.map((item, idx) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  navigator.vibrate?.(8);
                  setChecks((prev) => prev.map((v, i) => (i === idx ? !v : v)));
                }}
                className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left"
                style={{
                  backgroundColor: checks[idx] ? 'rgba(30,58,95,0.06)' : '#f9fafb',
                  border: `1px solid ${checks[idx] ? 'rgba(30,58,95,0.35)' : '#e5e7eb'}`,
                }}
              >
                <span
                  className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                  style={{
                    backgroundColor: checks[idx] ? NAVY : '#fff',
                    border: checks[idx] ? undefined : '1.5px solid #d1d5db',
                  }}
                >
                  {checks[idx] && <i className="ri-check-line text-white" style={{ fontSize: 14 }} />}
                </span>
                <span
                  className="text-xs leading-snug"
                  style={{ color: checks[idx] ? NAVY : '#4b5563' }}
                >
                  {item}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!allChecked}
            onClick={() => onRegister(duration, startDate)}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-opacity disabled:opacity-40"
            style={{ backgroundColor: GOLD, color: NAVY }}
          >
            <i className="ri-flag-fill" style={{ fontSize: 18 }} />
            Bismillah, Saya Siap
          </button>
          {!allChecked && (
            <p className="mt-2 text-center text-[11px] text-gray-400">
              Centang semua pernyataan di atas untuk melanjutkan.
            </p>
          )}
        </div>
      </div>

      {showDatePicker && (
        <DatePickerSheet
          selected={startDate}
          mode="future"
          subtitle="Tanggal mulai tantangan"
          onClose={() => setShowDatePicker(false)}
          onApply={(d) => {
            setStartDate(d);
            setShowDatePicker(false);
          }}
        />
      )}
    </div>,
    document.body
  );
}
