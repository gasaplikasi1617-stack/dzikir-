import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Bell,
  BellOff,
  BookHeart,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Clock,
  Compass,
  Feather,
  Flame,
  HandHeart,
  Heart,
  HelpCircle,
  Landmark,
  LayoutGrid,
  MapPin,
  Moon,
  MoonStar,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Sunrise,
  Sunset,
  Timer,
  Users,
  X,
  type LucideProps,
} from 'lucide-react';
import type React from 'react';

type IconProps = LucideProps & { size?: number };

const DEFAULT_STROKE = 1.75;

export const IconShalat = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Clock size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconQuran = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <BookOpen size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconDzikir = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <BookHeart size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconPuasa = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Moon size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconInfak = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <HandHeart size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconSun = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Sun size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconMoonClear = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <MoonStar size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconCalendar = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Calendar size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconCalendarCheck = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <CalendarCheck size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconTasbihBead = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <CircleDot size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconKiblat = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Compass size={size} strokeWidth={strokeWidth} {...rest} />
);

export const IconMasjid = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: IconProps) => (
  <Landmark size={size} strokeWidth={strokeWidth} {...rest} />
);

const ICON_MAP: Record<string, React.ComponentType<IconProps>> = {
  'ri-ancient-pavilion-line': Clock,
  'ri-book-open-line': BookOpen,
  'ri-book-open-fill': BookOpen,
  'ri-sparkling-line': BookHeart,
  'ri-sparkling-2-line': BookHeart,
  'ri-sparkling-2-fill': BookHeart,
  'ri-moon-clear-line': MoonStar,
  'ri-moon-clear-fill': MoonStar,
  'ri-moon-line': Moon,
  'ri-moon-fill': Moon,
  'ri-moon-foggy-line': Moon,
  'ri-haze-line': Sunrise,
  'ri-sun-foggy-line': Sunrise,
  'ri-sun-cloudy-line': Sunset,
  'ri-hand-heart-line': HandHeart,
  'ri-sun-line': Sun,
  'ri-sun-fill': Sun,
  'ri-calendar-line': Calendar,
  'ri-calendar-2-line': Calendar,
  'ri-calendar-check-line': CalendarCheck,
  'ri-donut-chart-line': CircleDot,
  'ri-compass-3-line': Compass,
  'ri-mosque-line': Landmark,
  'ri-heart-3-line': Heart,
  'ri-shield-check-line': ShieldCheck,
  'ri-leaf-line': Feather,
  'ri-checkbox-circle-fill': CheckCircle2,
  'ri-checkbox-circle-line': CheckCircle2,
  'ri-arrow-left-line': ArrowLeft,
  'ri-arrow-right-line': ArrowRight,
  'ri-arrow-left-s-line': ChevronLeft,
  'ri-arrow-right-s-line': ChevronRight,
  'ri-arrow-down-s-line': ChevronDown,
  'ri-arrow-up-s-line': ChevronUp,
  'ri-settings-3-line': Settings,
  'ri-sliders-horizontal': SlidersHorizontal,
  'ri-notification-3-fill': Bell,
  'ri-notification-3-line': Bell,
  'ri-notification-off-line': BellOff,
  'ri-map-pin-2-fill': MapPin,
  'ri-map-pin-2-line': MapPin,
  'ri-smartphone-line': Smartphone,
  'ri-close-line': X,
  'ri-apps-2-line': LayoutGrid,
  'ri-search-line': Search,
  'ri-question-line': HelpCircle,
  'ri-time-line': Timer,
  'ri-timer-line': Timer,
  'ri-group-line': Users,
  'ri-fire-line': Flame,
  'ri-fire-fill': Flame,
  'ri-check-line': Check,
  'ri-check-double-line': CheckCheck,
  'ri-forbid-2-line': Ban,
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
  const LucideComp = ICON_MAP[name];
  if (LucideComp) {
    return (
      <LucideComp
        size={size}
        strokeWidth={DEFAULT_STROKE}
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
