import { ArrowLeft } from 'lucide-react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { NAVY } from '../data/dzikirMeta';
import { MisykatIcon } from './Icons';

export function PageShell({
  title,
  children,
  color = NAVY,
  actions,
  leftAction,
  bgClass = 'bg-gray-100',
  onBack,
  hideBack = false,
}: {
  title: string;
  children: React.ReactNode;
  color?: string;
  actions?: React.ReactNode;
  leftAction?: React.ReactNode;
  bgClass?: string;
  onBack?: () => void;
  hideBack?: boolean;
}) {
  const navigate = useNavigate();

  return (
    <div className={`flex h-full flex-col ${bgClass}`}>
      <header
        className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2 pb-2 text-white"
        style={{
          backgroundColor: color,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 8px)',
        }}
      >
        <div className="flex items-center justify-start">
          {!hideBack ? (
            <button
              type="button"
              aria-label="Kembali"
              onClick={onBack ?? (() => navigate(-1))}
              className="p-2"
            >
              <ArrowLeft size={21} strokeWidth={1.75} />
            </button>
          ) : leftAction ? (
            leftAction
          ) : (
            <span className="w-9" />
          )}
        </div>
        <h1 className="truncate text-center text-base font-bold">{title}</h1>
        <div className="flex min-w-[40px] items-center justify-end">{actions}</div>
      </header>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

export function SegmentedTabs({
  tabs,
  active,
  onChange,
  className = 'mx-4 mt-3',
}: {
  tabs: Array<{ title: string; icon?: string }>;
  active: number;
  onChange: (index: number) => void;
  className?: string;
}) {
  return (
    <div className={`${className} flex rounded-xl bg-white p-1 shadow-sm`}>
      {tabs.map((tab, idx) => (
        <button
          key={tab.title}
          type="button"
          onClick={() => onChange(idx)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-[13px]"
          style={
            active === idx
              ? { backgroundColor: NAVY, color: '#fff', fontWeight: 700 }
              : { color: '#6b7280', fontWeight: 500 }
          }
        >
          {tab.icon && <MisykatIcon name={tab.icon} size={17} />}
          {tab.title}
        </button>
      ))}
    </div>
  );
}
