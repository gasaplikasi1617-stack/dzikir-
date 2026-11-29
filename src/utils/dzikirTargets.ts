import { DZIKIR_PAGI, DZIKIR_PETANG, type DzikirItem } from '../data/dzikirData';

export type DzikirTargetKind = 'pagi' | 'petang';

const CUSTOM_TARGETS_KEY = 'dzikir_custom_targets_v1';
const TARGETS_EVENT = 'dzikir-targets-changed';

export function clampTargetCount(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(9999, Math.round(value)));
}

export function getCustomTargets(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_TARGETS_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    if (!raw || typeof raw !== 'object') return {};
    const clean: Record<string, number> = {};
    for (const [id, val] of Object.entries(raw)) {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 1) {
        clean[id] = clampTargetCount(n);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getDzikirItems(kind: DzikirTargetKind): DzikirItem[] {
  const base = kind === 'pagi' ? DZIKIR_PAGI : DZIKIR_PETANG;
  const custom = getCustomTargets();
  return base.map((item) => {
    const override = custom[item.id];
    return override && override !== item.repeat ? { ...item, repeat: override } : item;
  });
}

export function getCustomTargetsOverrideCount(): number {
  const custom = getCustomTargets();
  const all = [...DZIKIR_PAGI, ...DZIKIR_PETANG];
  return all.filter((item) => {
    const v = custom[item.id];
    return typeof v === 'number' && v !== item.repeat;
  }).length;
}

export function saveCustomTargets(nextMap: Record<string, number>): void {
  const defaults = new Map<string, number>();
  for (const item of DZIKIR_PAGI) defaults.set(item.id, item.repeat);
  for (const item of DZIKIR_PETANG) defaults.set(item.id, item.repeat);

  const pruned: Record<string, number> = {};
  for (const [id, val] of Object.entries(nextMap)) {
    const def = defaults.get(id);
    if (def === undefined) continue;
    const clamped = clampTargetCount(val);
    if (clamped !== def) {
      pruned[id] = clamped;
    }
  }

  if (Object.keys(pruned).length === 0) {
    localStorage.removeItem(CUSTOM_TARGETS_KEY);
  } else {
    localStorage.setItem(CUSTOM_TARGETS_KEY, JSON.stringify(pruned));
  }
  window.dispatchEvent(new CustomEvent(TARGETS_EVENT));
}

export function resetAllCustomTargets(): void {
  localStorage.removeItem(CUSTOM_TARGETS_KEY);
  window.dispatchEvent(new CustomEvent(TARGETS_EVENT));
}

export function subscribeDzikirTargets(cb: () => void): () => void {
  const onEvent = () => cb();
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === CUSTOM_TARGETS_KEY) cb();
  };
  window.addEventListener(TARGETS_EVENT, onEvent);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(TARGETS_EVENT, onEvent);
    window.removeEventListener('storage', onStorage);
  };
}
