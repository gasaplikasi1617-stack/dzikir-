import { BookHeart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { IconQuran } from './Icons';
import {
  dismissTilawahReminderPopup,
  getActiveTilawahReminder,
  subscribeTilawahReminderPopup,
  type ActiveTilawahReminder,
} from '../utils/quranStorage';

export function TilawahReminderModal() {
  const navigate = useNavigate();
  const [reminder, setReminder] = useState<ActiveTilawahReminder | null>(() =>
    getActiveTilawahReminder()
  );

  useEffect(() => {
    return subscribeTilawahReminderPopup(() => {
      setReminder(getActiveTilawahReminder());
    });
  }, []);

  if (!reminder) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tilawah-reminder-title"
    >
      <div className="popup-in w-full max-w-[360px] overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div
          className="px-5 pb-5 pt-6 text-center text-white"
          style={{ background: `linear-gradient(145deg, #0F233D 0%, ${NAVY} 62%, #059669 100%)` }}
        >
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'rgba(232,185,48,0.2)', color: GOLD }}
          >
            {reminder.isFridayKahfi ? (
              <BookHeart size={26} strokeWidth={1.75} />
            ) : (
              <IconQuran size={28} strokeWidth={1.6} />
            )}
          </div>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: GOLD }}>
            {reminder.isFridayKahfi ? 'Amalan Sunnah Hari Jumat' : 'Pengingat Tilawah Harian'}
          </p>
          <h2 id="tilawah-reminder-title" className="mt-1 text-lg font-black leading-snug text-balance">
            {reminder.title}
          </h2>
        </div>

        <div className="p-5">
          <p className="text-center text-xs leading-relaxed text-gray-600">{reminder.subtitle}</p>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(10);
                const path = reminder.targetPath;
                dismissTilawahReminderPopup();
                navigate(path);
              }}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white active:scale-[0.98]"
              style={{ backgroundColor: NAVY }}
            >
              <IconQuran size={18} strokeWidth={1.65} style={{ color: GOLD }} />
              {reminder.ctaLabel}
            </button>
            <button
              type="button"
              onClick={() => dismissTilawahReminderPopup()}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-gray-100 text-xs font-bold text-gray-600 active:scale-[0.98]"
            >
              Ingatkan Nanti
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
