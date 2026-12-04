import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageShell } from '../components/PageShell';
import { GOLD, NAVY, TASBIH_PRESETS, TASBIH_TARGETS } from '../data/dzikirMeta';

const TASBIH_STORAGE_KEY = 'tasbih_state';

interface TasbihState {
  presetId: string;
  target: number;
  count: number;
  cycles: number;
  totalAll: number;
}

const DEFAULT_TASBIH: TasbihState = {
  presetId: 'subhanallah',
  target: 33,
  count: 0,
  cycles: 0,
  totalAll: 0,
};

function loadTasbihState(): TasbihState {
  try {
    const raw = localStorage.getItem(TASBIH_STORAGE_KEY);
    if (raw) return { ...DEFAULT_TASBIH, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_TASBIH;
}

export function TasbihPage() {
  const [state, setState] = useState<TasbihState>(loadTasbihState);

  useEffect(() => {
    localStorage.setItem(TASBIH_STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const preset = TASBIH_PRESETS.find((p) => p.id === state.presetId) ?? TASBIH_PRESETS[0];
  const progress = state.target > 0 ? (state.count % state.target) / state.target : 0;
  const circumference = 2 * Math.PI * 88;
  const displayCount = state.count % state.target || (state.count > 0 ? state.target : 0);

  const handleCount = () => {
    setState((prev) => {
      const nextCount = prev.count + 1;
      const completedCycle = prev.target > 0 && nextCount % prev.target === 0;
      navigator.vibrate?.(completedCycle ? [80, 60, 80] : 10);
      return {
        ...prev,
        count: nextCount,
        cycles: completedCycle ? prev.cycles + 1 : prev.cycles,
        totalAll: prev.totalAll + 1,
      };
    });
  };

  const selectPreset = (presetId: string, target: number) => {
    setState((prev) => ({ ...prev, presetId, target, count: 0, cycles: 0 }));
  };

  return (
    <PageShell title="Tasbih Digital" color={NAVY} bgClass="bg-gray-100">
      <div className="flex h-full flex-col p-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TASBIH_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPreset(p.id, p.target)}
              className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold"
              style={
                state.presetId === p.id
                  ? { backgroundColor: NAVY, color: '#fff' }
                  : { backgroundColor: '#fff', color: NAVY, border: '1px solid rgba(30,58,95,0.3)' }
              }
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-3 rounded-2xl bg-white p-4 text-center shadow-sm">
          <p
            dir="rtl"
            className="text-[28px] leading-relaxed"
            style={{ fontFamily: "'Noto Naskh Arabic', serif", color: NAVY }}
          >
            {preset.arabic}
          </p>
          <p className="mt-1 text-sm font-semibold text-gray-600">{preset.label}</p>
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <span className="text-xs font-semibold text-gray-500">Target:</span>
          {TASBIH_TARGETS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setState((prev) => ({ ...prev, target: t, count: 0, cycles: 0 }))}
              className="rounded-lg px-3 py-1.5 text-xs font-bold"
              style={
                state.target === t
                  ? { backgroundColor: GOLD, color: NAVY }
                  : { backgroundColor: '#fff', color: NAVY, border: '1px solid rgba(30,58,95,0.3)' }
              }
            >
              {t}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCount}
          className="flex flex-1 flex-col items-center justify-center"
          aria-label="Hitung tasbih"
        >
          <span className="relative">
            <svg width={200} height={200} viewBox="0 0 200 200">
              <circle cx={100} cy={100} r={88} fill="none" stroke="#d1d5db" strokeWidth={8} />
              <circle
                cx={100}
                cy={100}
                r={88}
                fill="none"
                stroke={GOLD}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress)}
                transform="rotate(-90 100 100)"
                style={{ transition: 'stroke-dashoffset 200ms' }}
              />
            </svg>
            <span className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
              <span className="text-[52px] font-black leading-none" style={{ color: NAVY }}>
                {displayCount}
              </span>
              <span className="mt-1 text-xs font-semibold text-gray-400">dari {state.target}</span>
            </span>
          </span>
          <span className="mt-4 text-sm font-medium text-gray-500">
            Tap di mana saja untuk menghitung
          </span>
        </button>

        <div className="mb-2 flex items-center gap-2">
          <div className="flex flex-1 flex-col items-center rounded-xl bg-white py-3 shadow-sm">
            <span className="text-xl font-black" style={{ color: GOLD }}>
              {state.cycles}
            </span>
            <span className="text-[10px] text-gray-500">Putaran</span>
          </div>
          <div className="flex flex-1 flex-col items-center rounded-xl bg-white py-3 shadow-sm">
            <span className="text-xl font-black" style={{ color: NAVY }}>
              {state.count}
            </span>
            <span className="text-[10px] text-gray-500">Sesi Ini</span>
          </div>
          <div className="flex flex-1 flex-col items-center rounded-xl bg-white py-3 shadow-sm">
            <span className="text-xl font-black" style={{ color: NAVY }}>
              {state.totalAll.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-gray-500">Total Semua</span>
          </div>
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, count: 0, cycles: 0 }))}
            className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-xl bg-red-500 text-white shadow-sm"
            aria-label="Reset sesi"
          >
            <RotateCcw size={18} strokeWidth={1.75} />
            <span className="mt-0.5 text-[9px]">Reset</span>
          </button>
        </div>
      </div>
    </PageShell>
  );
}
