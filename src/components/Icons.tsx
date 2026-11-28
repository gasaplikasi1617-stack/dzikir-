import type React from 'react';

interface SvgIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const strokeProps = (size = 22) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const IconShalat = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M12 3l-2 3h4l-2-3Z" />
    <path d="M6 10a6 6 0 0 1 12 0" />
    <path d="M3 21h18" />
    <path d="M5 21v-7h14v7" />
    <path d="M9 21v-4h6v4" />
  </svg>
);

export const IconQuran = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M2 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6Z" />
    <path d="M12 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6Z" />
  </svg>
);

export const IconDzikir = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <circle cx="12" cy="5" r="2" />
    <circle cx="6.5" cy="8" r="2" />
    <circle cx="17.5" cy="8" r="2" />
    <circle cx="5" cy="14" r="2" />
    <circle cx="19" cy="14" r="2" />
    <circle cx="8" cy="19" r="2" />
    <circle cx="16" cy="19" r="2" />
  </svg>
);

export const IconPuasa = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </svg>
);

export const IconInfak = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M11 14h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16" />
    <path d="M7 20l1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-3.65 3.1" />
    <path d="M2 15h3v5H2z" />
    <path d="M12 6V3" />
    <path d="M9.5 4.2 12 3l2.5 1.2" />
  </svg>
);

export const IconSun = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <circle cx="12" cy="12" r="3.6" />
    <path d="M12 3.5v2" />
    <path d="M12 18.5v2" />
    <path d="M3.5 12h2" />
    <path d="M18.5 12h2" />
    <path d="M6 6l1.4 1.4" />
    <path d="M16.6 16.6 18 18" />
    <path d="M18 6l-1.4 1.4" />
    <path d="M7.4 16.6 6 18" />
  </svg>
);

export const IconMoonClear = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M19.5 13.5A7.5 7.5 0 0 1 10.5 4.5 7.5 7.5 0 1 0 19.5 13.5Z" />
    <path d="M17 4.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6Z" />
  </svg>
);

export const IconCalendar = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M8 3v4M16 3v4M4 9.5h16" />
    <path d="M12.9 12.8a2.9 2.9 0 1 0 2.6 4.2 3.4 3.4 0 0 1-2.6-4.2Z" />
  </svg>
);

export const IconCalendarCheck = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M8 3v4M16 3v4M4 9.5h16" />
    <path d="M9 14.8l2 2 4-4.2" />
  </svg>
);

export const IconTasbihBead = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <circle cx="12" cy="10" r="6.2" />
    <path d="M12 16.2v2.2" />
    <circle cx="12" cy="20" r="1.5" />
    <path d="M12 3.8h.01" strokeWidth={2.4} />
  </svg>
);

export const IconKiblat = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <circle cx="12" cy="12" r="9" />
    <polygon points="15.8,8.2 13.4,13.4 8.2,15.8 10.6,10.6" />
    <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21" />
  </svg>
);

export const IconMasjid = ({ size, ...rest }: SvgIconProps) => (
  <svg {...strokeProps(size)} {...rest}>
    <path d="M12 2.5v2" />
    <path d="M8 10a4 4 0 0 1 8 0" />
    <path d="M4 21v-8h16v8" />
    <path d="M2 21h20" />
    <path d="M10 21v-4a2 2 0 0 1 4 0v4" />
    <path d="M6.5 10V7.5M17.5 10V7.5" />
  </svg>
);

const ICON_MAP: Record<string, React.ComponentType<SvgIconProps>> = {
  'ri-ancient-pavilion-line': IconShalat,
  'ri-book-open-line': IconQuran,
  'ri-sparkling-line': IconDzikir,
  'ri-sparkling-2-line': IconDzikir,
  'ri-moon-clear-line': IconPuasa,
  'ri-moon-clear-fill': IconPuasa,
  'ri-moon-line': IconPuasa,
  'ri-moon-fill': IconMoonClear,
  'ri-hand-heart-line': IconInfak,
  'ri-sun-line': IconSun,
  'ri-sun-fill': IconSun,
  'ri-calendar-line': IconCalendar,
  'ri-calendar-2-line': IconCalendar,
  'ri-calendar-check-line': IconCalendarCheck,
  'ri-donut-chart-line': IconTasbihBead,
  'ri-compass-3-line': IconKiblat,
  'ri-mosque-line': IconMasjid,
};

export function MisykatIcon({
  name,
  size = 18,
  color,
  className,
  style,
}: {
  name: string;
  size?: number;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const SvgComp = ICON_MAP[name];
  if (SvgComp) {
    return (
      <SvgComp
        size={size}
        className={className}
        style={{ color, flexShrink: 0, ...style }}
      />
    );
  }
  return (
    <i
      className={className ? `${name} ${className}` : name}
      style={{ fontSize: size, color, ...style }}
    />
  );
}

export function AnimatedCheckIcon({
  checked,
  size = 24,
  color = '#1E3A5F',
  uncheckedColor,
  pop = false,
}: {
  checked: boolean;
  size?: number;
  color?: string;
  uncheckedColor?: string;
  pop?: boolean;
}) {
  const style = pop
    ? {
        transform: checked ? 'scale(1.15)' : undefined,
        transition: 'transform 300ms cubic-bezier(0.175, 0.885, 0.32, 1.6)',
      }
    : undefined;

  if (checked) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={style}>
        <path d="M22 5.18 10.59 16.6l-4.24-4.24 1.41-1.41 2.83 2.83 10-10L22 5.18zm-2.21 5.04c.13.57.21 1.17.21 1.78 0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8c1.58 0 3.04.46 4.28 1.25l1.44-1.44C16.1 2.67 14.13 2 12 2 6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10c0-1.19-.22-2.33-.6-3.39l-1.61 1.61z" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={uncheckedColor ?? color}
      style={style}
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z" />
    </svg>
  );
}
