import { LayoutGrid, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import {
  IconCalendar,
  IconDzikir,
  IconKiblat,
  IconMasjid,
  IconMoonClear,
  IconQuran,
  IconShalat,
  IconSun,
  IconTasbihBead,
} from './Icons';
import { PWAInstallSheet } from './PWAInstallSheet';

const QUICK_MENU_ITEMS = [
  { id: 'alquran', label: 'Baca Al-Qur’an', to: '/alquran', Icon: IconQuran },
  { id: 'kalender', label: 'Kalender & Puasa Sunnah', to: '/kalender', Icon: IconCalendar },
  { id: 'jadwal-sholat', label: 'Jadwal Sholat & Adzan', to: '/jadwal-sholat', Icon: IconShalat },
  { id: 'kiblat', label: 'Arah Kiblat', to: '/kiblat', Icon: IconKiblat },
  { id: 'masjid', label: 'Masjid Terdekat', to: '/masjid-terdekat', Icon: IconMasjid },
  { id: 'dzikir-pagi', label: 'Dzikir Pagi', to: '/dzikir/pagi', Icon: IconSun },
  { id: 'dzikir-petang', label: 'Dzikir Petang', to: '/dzikir/petang', Icon: IconMoonClear },
  { id: 'tasbih', label: 'Tasbih Digital', to: '/tasbih', Icon: IconTasbihBead },
  { id: 'dzikir-menu', label: 'Menu Dzikir', to: '/dzikir', Icon: IconDzikir },
];

export function TrackerFab({ current = 'dzikir' }: { current?: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [popping, setPopping] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  const toggle = () => {
    navigator.vibrate?.(10);
    setPopping(true);
    window.setTimeout(() => setPopping(false), 280);
    setOpen((v) => !v);
  };

  const items = QUICK_MENU_ITEMS.filter((item) => item.id !== current);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Tutup menu dzikir"
          className="fixed inset-0 z-30 bg-black/20"
          onClick={() => setOpen(false)}
        />
      )}

      {open && (
        <div
          className="fixed z-40 flex flex-col items-end gap-2.5"
          style={{
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)',
            right: 'max(20px, calc(50vw - 195px))',
          }}
        >
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(10);
              setOpen(false);
              setInstallOpen(true);
            }}
            className="dial-item flex items-center gap-2.5 rounded-full bg-white py-2 pl-4 pr-2 shadow-lg active:scale-95"
            style={{ animationDelay: `${items.length * 55}ms` }}
          >
            <span className="text-xs font-bold" style={{ color: NAVY }}>
              Instal Aplikasi (Android)
            </span>
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full"
              style={{ background: 'linear-gradient(135deg, #2E5580, #1E3A5F)' }}
            >
              <Smartphone size={16} strokeWidth={1.75} style={{ color: GOLD }} />
            </span>
          </button>

          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigator.vibrate?.(10);
                setOpen(false);
                navigate(item.to);
              }}
              className="dial-item flex items-center gap-2.5 rounded-full bg-white py-2 pl-4 pr-2 shadow-lg active:scale-95"
              style={{ animationDelay: `${(items.length - 1 - idx) * 55}ms` }}
            >
              <span className="text-xs font-bold" style={{ color: NAVY }}>
                {item.label}
              </span>
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ background: 'linear-gradient(135deg, #2E5580, #1E3A5F)' }}
              >
                <item.Icon size={16} style={{ color: GOLD }} />
              </span>
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        aria-label="Menu dzikir cepat"
        onClick={toggle}
        className={`fixed z-40 flex h-[52px] w-[52px] items-center justify-center rounded-full transition-transform active:scale-90 ${
          popping ? 'fab-pop' : ''
        }`}
        style={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)',
          right: 'max(20px, calc(50vw - 195px))',
          background: 'linear-gradient(135deg, #F6D96B, #E8B930 55%, #D29A14)',
          boxShadow: '0 6px 18px rgba(232,185,48,0.45)',
        }}
      >
        {open ? (
          <X
            size={21}
            strokeWidth={2}
            style={{
              color: NAVY,
              transition: 'transform 240ms cubic-bezier(0.34, 1.3, 0.64, 1)',
              transform: 'rotate(90deg)',
            }}
          />
        ) : (
          <LayoutGrid
            size={21}
            strokeWidth={1.75}
            style={{
              color: NAVY,
              transition: 'transform 240ms cubic-bezier(0.34, 1.3, 0.64, 1)',
              transform: 'rotate(0deg)',
            }}
          />
        )}
      </button>

      <PWAInstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </>
  );
}

export interface CoachStep {
  target: string;
  title: string;
  text: string;
}

export function CoachTour({
  id,
  steps,
  forceOpen = false,
  onClose,
}: {
  id: string;
  steps: CoachStep[];
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const storageKey = `coach_done:${id}`;
  const [active, setActive] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (forceOpen) {
      setStepIdx(0);
      setActive(true);
    }
  }, [forceOpen]);

  useEffect(() => {
    if (!active) return;
    const step = steps[stepIdx];
    const el = document.querySelector(step.target);
    if (!el) {
      if (stepIdx < steps.length - 1) {
        setStepIdx((i) => i + 1);
      } else {
        localStorage.setItem(storageKey, '1');
        setActive(false);
        onCloseRef.current?.();
      }
      return;
    }

    el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    const update = () => {
      const r = el.getBoundingClientRect();
      setRect({ x: r.left - 8, y: r.top - 8, w: r.width + 16, h: r.height + 16 });
    };
    const timer = window.setTimeout(update, 60);
    window.addEventListener('resize', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', update);
    };
  }, [active, stepIdx, steps, storageKey]);

  if (!active || !rect) return null;

  const step = steps[stepIdx];
  const isLast = stepIdx === steps.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const placeBelow = rect.y + rect.h + 190 < vh;
  const top = placeBelow ? rect.y + rect.h + 14 : undefined;
  const bottom = placeBelow ? undefined : vh - rect.y + 14;

  const finish = () => {
    localStorage.setItem(storageKey, '1');
    setActive(false);
    onCloseRef.current?.();
  };

  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <svg width={vw} height={vh} className="absolute inset-0">
        <defs>
          <mask id="coach-hole">
            <rect width={vw} height={vh} fill="#fff" />
            <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={18} fill="#000" />
          </mask>
        </defs>
        <rect width={vw} height={vh} fill="rgba(10,18,30,0.72)" mask="url(#coach-hole)" />
      </svg>

      <div
        className="pointer-events-none absolute animate-pulse rounded-[20px]"
        style={{
          left: rect.x - 3,
          top: rect.y - 3,
          width: rect.w + 6,
          height: rect.h + 6,
          border: `2px solid ${GOLD}`,
        }}
      />

      <div
        key={stepIdx}
        className="popup-in absolute inset-x-5 mx-auto max-w-[360px] rounded-2xl bg-white p-4 shadow-xl"
        style={{ top, bottom }}
      >
        <p className="text-sm font-bold" style={{ color: NAVY }}>
          {step.title}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-gray-500">{step.text}</p>
        <div className="mt-3.5 flex items-center">
          <div className="flex flex-1 gap-1.5">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === stepIdx ? 18 : 6,
                  backgroundColor: idx === stepIdx ? GOLD : '#e5e7eb',
                }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={finish}
            className="px-2.5 py-1.5 text-xs font-semibold text-gray-400"
          >
            Lewati
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(8);
              if (isLast) finish();
              else setStepIdx((i) => i + 1);
            }}
            className="rounded-xl px-4 py-2 text-xs font-bold text-white"
            style={{ backgroundColor: NAVY }}
          >
            {isLast ? 'Selesai' : 'Lanjut'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
