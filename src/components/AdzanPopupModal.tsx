import { Check, Loader2, MapPin, MoonStar, Sun, Volume1, Volume2 } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { IconMasjid } from '../components/Icons';
import { GOLD, NAVY } from '../data/dzikirMeta';
import {
  dismissAdzanPopup,
  getAdzanState,
  playAdzanSound,
  stopAdzanSound,
  subscribeAdzanState,
} from '../utils/adzanNotifier';
import { getAdzanSettings } from '../utils/prayerAndHijri';

export function AdzanPopupModal() {
  const navigate = useNavigate();
  const adzanState = useSyncExternalStore(subscribeAdzanState, getAdzanState, getAdzanState);
  const popup = adzanState.activePopup;

  if (!popup) return null;

  const settings = getAdzanSettings();
  const showDzikirShortcut = popup.prayerKey === 'fajr' || popup.prayerKey === 'asr';
  const dzikirTo = popup.prayerKey === 'fajr' ? '/dzikir/pagi' : '/dzikir/petang';
  const dzikirLabel = popup.prayerKey === 'fajr' ? 'Lanjut Dzikir Pagi' : 'Lanjut Dzikir Petang';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] mx-auto flex max-w-[430px] items-center justify-center bg-black/65 p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adzan-popup-title"
    >
      <div
        className="popup-in relative w-full overflow-hidden rounded-[26px] text-white shadow-2xl"
        style={{
          background: 'linear-gradient(155deg, #0D1A2C, #1E3A5F 58%, #24466E)',
          border: '1px solid rgba(232,185,48,0.38)',
        }}
      >
        <div
          className="pointer-events-none absolute -top-16 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full blur-2xl"
          style={{ backgroundColor: 'rgba(232,185,48,0.18)' }}
        />

        <div className="relative px-6 pb-6 pt-6 text-center">
          <div className="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold">
            <span
              className="h-2 w-2 animate-pulse rounded-full"
              style={{ backgroundColor: GOLD }}
            />
            <span style={{ color: GOLD }}>
              {popup.isTest ? 'SIMULASI NOTIFIKASI ADZAN' : 'WAKTU SHOLAT TELAH TIBA'}
            </span>
          </div>

          <div
            className="mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg"
            style={{ backgroundColor: 'rgba(232,185,48,0.16)', border: `1px solid ${GOLD}55` }}
          >
            <IconMasjid size={32} strokeWidth={1.6} style={{ color: GOLD }} />
          </div>

          <p
            dir="rtl"
            className="mt-4 text-xl font-semibold leading-relaxed"
            style={{ fontFamily: "'Noto Naskh Arabic', serif", color: GOLD }}
          >
            {popup.arabicCall}
          </p>

          <h2 id="adzan-popup-title" className="mt-2 text-2xl font-black tracking-tight">
            Adzan {popup.prayerLabel}
          </h2>

          <p className="mt-1 flex items-center justify-center gap-2 text-sm text-white/80">
            <span className="font-bold tabular-nums text-white">{popup.timeText}</span>
            <span>·</span>
            <span className="flex items-center gap-1 truncate">
              <MapPin size={14} strokeWidth={1.75} style={{ color: GOLD }} />
              {popup.locationName}
            </span>
          </p>

          {settings.soundId !== 'silent' && (
            <div className="mt-5 rounded-2xl bg-white/10 p-3.5">
              {adzanState.autoplayBlocked ? (
                <>
                  <p className="text-xs leading-relaxed text-amber-200">
                    Browser menahan pemutaran otomatis sebelum interaksi. Ketuk tombol di bawah untuk
                    memutar suara adzan penuh.
                  </p>
                  <button
                    type="button"
                    onClick={() => void playAdzanSound(settings.soundId, settings.volume, false)}
                    className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black active:scale-95"
                    style={{ backgroundColor: GOLD, color: NAVY }}
                  >
                    <Volume2 size={16} strokeWidth={1.75} />
                    Putar Suara Adzan ({Math.round(settings.volume * 100)}%)
                  </button>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-left">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'rgba(232,185,48,0.2)' }}
                    >
                      {adzanState.isLoading ? (
                        <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
                      ) : adzanState.isPlaying ? (
                        <Volume2 size={18} strokeWidth={1.75} style={{ color: GOLD }} />
                      ) : (
                        <Volume1 size={18} strokeWidth={1.75} style={{ color: GOLD }} />
                      )}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        {adzanState.isLoading
                          ? 'Memuat audio adzan…'
                          : adzanState.isPlaying
                            ? 'Suara adzan sedang berkumandang'
                            : 'Suara adzan siap diputar'}
                      </p>
                      <p className="text-[10px] text-white/65">
                        Volume {Math.round(settings.volume * 100)}%
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (adzanState.isPlaying || adzanState.isLoading) {
                        stopAdzanSound();
                      } else {
                        void playAdzanSound(settings.soundId, settings.volume, false);
                      }
                    }}
                    className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold active:scale-95"
                    style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: '#fff' }}
                  >
                    {adzanState.isPlaying || adzanState.isLoading ? 'Hentikan' : 'Putar'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {showDzikirShortcut && (
              <button
                type="button"
                onClick={() => {
                  dismissAdzanPopup();
                  navigate(dzikirTo);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black shadow-md active:scale-[0.98]"
                style={{ backgroundColor: GOLD, color: NAVY }}
              >
                {popup.prayerKey === 'fajr' ? (
                  <Sun size={16} strokeWidth={1.75} />
                ) : (
                  <MoonStar size={16} strokeWidth={1.75} />
                )}
                {dzikirLabel}
              </button>
            )}
            <button
              type="button"
              onClick={dismissAdzanPopup}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold transition-transform active:scale-[0.98]"
              style={
                showDzikirShortcut
                  ? { backgroundColor: 'rgba(255,255,255,0.14)', color: '#fff' }
                  : { backgroundColor: GOLD, color: NAVY }
              }
            >
              <Check size={17} strokeWidth={1.75} />
              {adzanState.isPlaying ? 'Matikan Adzan & Tutup' : 'Mengerti & Tutup'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
