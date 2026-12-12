import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Bell,
  BellOff,
  Calendar,
  CalendarCheck,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Feather,
  Flame,
  HandHeart,
  Heart,
  HelpCircle,
  LayoutGrid,
  MapPin,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Timer,
  Users,
  X,
  type LucideProps,
} from 'lucide-react';
import type React from 'react';

export type IconProps = Omit<React.SVGProps<SVGSVGElement>, 'color'> & {
  size?: number | string;
  strokeWidth?: number | string;
  color?: string;
};

const DEFAULT_STROKE = 1.65;

/**
 * Orang sholat dalam posisi sujud khusyuk di atas sajadah.
 */
export const IconShalat = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Sajadah */}
    <path
      d="M2.5 19.4h19"
      stroke="currentColor"
      strokeWidth={Number(strokeWidth) + 0.1}
      strokeLinecap="round"
    />
    <path
      d="M4 21h16"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth={1.2}
      strokeLinecap="round"
      strokeDasharray="1.5 2.5"
    />
    {/* Kepala bersujud */}
    <circle
      cx="6.1"
      cy="15.8"
      r="2.05"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth={strokeWidth}
    />
    {/* Tubuh & kaki dalam sujud */}
    <path
      d="M8.4 14.3c1.5-4.3 5.5-5.7 7.4-2.8 1.2 1.8 1.2 4.7 3.4 7.7H12.8c-.7-1.6-1.6-2.4-2.5-1.5L8.6 19.2c-.8-1.4-.9-3.3-.2-4.9Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Tangan bertumpu di sajadah */}
    <path
      d="M4.4 19.2h3.4"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Mushaf Al-Qur'an terbuka di atas rehal dengan pita pembatas.
 */
export const IconQuran = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Halaman kiri */}
    <path
      d="M3.2 6.2c3-1.1 6.3-.5 8.8 1.8v8.4c-2.5-1.7-5.8-2.2-8.8-1.2V6.2Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Halaman kanan */}
    <path
      d="M20.8 6.2c-3-1.1-6.3-.5-8.8 1.8v8.4c2.5-1.7 5.8-2.2 8.8-1.2V6.2Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Baris tulisan khat */}
    <path
      d="M5.4 9c1.6-.4 3.1-.1 4.4.7M5.4 11.7c1.6-.4 3.1-.1 4.4.7M18.6 9c-1.6-.4-3.1-.1-4.4.7M18.6 11.7c-1.6-.4-3.1-.1-4.4.7"
      stroke="currentColor"
      strokeWidth={1.35}
      strokeLinecap="round"
    />
    {/* Pita pembatas mushaf */}
    <path
      d="M12 16.4v3.1l-.9-.8m.9.8.9-.8"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Rehal kayu menyilang */}
    <path
      d="M6.4 15.6 16.2 21M17.6 15.6 7.8 21"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Dua telapak tangan menengadah berdoa dan berdzikir.
 */
export const IconDzikir = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Cahaya doa di atas */}
    <path
      d="M12 3.2v1.8m-2.7-.8.9 1.3m4.5-1.3-.9 1.3"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
    />
    {/* Tangan kiri menengadah */}
    <path
      d="M4.2 11.8c-.4-1.3.4-2.3 1.4-2 .7.2 1.2 1 1.6 2.1l1.2-4.1c.2-.9 1.4-.9 1.7 0l.8 4.4v4.7c-2.2 0-4.2-.8-5.4-2.4-.6-.8-1-1.7-1.3-2.7Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Tangan kanan menengadah */}
    <path
      d="M19.8 11.8c.4-1.3-.4-2.3-1.4-2-.7.2-1.2 1-1.6 2.1l-1.2-4.1c-.2-.9-1.4-.9-1.7 0l-.8 4.4v4.7c2.2 0 4.2-.8 5.4-2.4.6-.8 1-1.7 1.3-2.7Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Pergelangan */}
    <path
      d="M6.8 19.8h4.1M13.1 19.8h4.1"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Hilal bulan sabit dengan lentera ramadhan (Puasa).
 */
export const IconPuasa = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Bulan sabit hilal */}
    <path
      d="M15.4 17.7A7.2 7.2 0 0 1 9.6 4.4a6.4 6.4 0 1 0 9.4 11.6c-1.1.9-2.3 1.5-3.6 1.7Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Lentera kecil tergantung */}
    <path
      d="M16.5 4.2v2.3M14.7 8.4l1.8-1.9 1.8 1.9v3.8l-1.8 1.2-1.8-1.2V8.4Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="16.5" cy="10.2" r="0.7" fill="currentColor" />
  </svg>
);

export const IconInfak = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: LucideProps) => (
  <HandHeart size={size} strokeWidth={strokeWidth} {...rest} />
);

/**
 * Matahari pagi terbit di balik cakrawala lembut (Dzikir Pagi).
 */
export const IconSun = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Sinar matahari */}
    <path
      d="M12 3.2v2.2M5.8 5.8l1.6 1.6M18.2 5.8l-1.6 1.6M3.2 12h2.2M18.6 12h2.2"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
    {/* Kubah matahari terbit */}
    <path
      d="M7.2 15.2a4.8 4.8 0 0 1 9.6 0"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
    {/* Ufuk pagi */}
    <path
      d="M3 15.4h18M6.2 18.8h11.6"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Bulan sabit senja & bintang (Dzikir Petang).
 */
export const IconMoonClear = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    <path
      d="M18.6 15.2A7.4 7.4 0 0 1 9.8 4.1a7.6 7.6 0 1 0 10.6 10.6c-.6.2-1.2.4-1.8.5Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Bintang senja */}
    <path
      d="m16.8 5.2.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5.5-1.4Z"
      fill="currentColor"
    />
  </svg>
);

/**
 * Kalender Puasa bertanda hilal.
 */
export const IconCalendar = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    <rect
      x="3.5"
      y="5.2"
      width="17"
      height="15.3"
      rx="3"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth={strokeWidth}
    />
    <path
      d="M8 3.2v3.3M16 3.2v3.3M3.7 9.6h16.6"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
    {/* Hilal di dalam kalender */}
    <path
      d="M13.8 16.9a3.1 3.1 0 0 1-2.5-5.3 3.4 3.4 0 1 0 4 4.9c-.5.3-1 .4-1.5.4Z"
      fill="currentColor"
    />
  </svg>
);

export const IconCalendarCheck = ({ size = 22, strokeWidth = DEFAULT_STROKE, ...rest }: LucideProps) => (
  <CalendarCheck size={size} strokeWidth={strokeWidth} {...rest} />
);

/**
 * Untaian biji tasbih dengan kepala imam dan rumbai.
 */
export const IconTasbihBead = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Tali tasbih */}
    <circle
      cx="12"
      cy="9.6"
      r="6.2"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth={1.25}
    />
    {/* Biji-biji tasbih */}
    <circle cx="12" cy="3.4" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="16.4" cy="5.2" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="18.2" cy="9.6" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="16.4" cy="14" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="7.6" cy="5.2" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="5.8" cy="9.6" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    <circle cx="7.6" cy="14" r="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth={1.35} />
    {/* Kepala tasbih (Imam) */}
    <rect
      x="10.8"
      y="14.7"
      width="2.4"
      height="3.8"
      rx="1.2"
      fill="currentColor"
      fillOpacity="0.4"
      stroke="currentColor"
      strokeWidth={strokeWidth}
    />
    {/* Rumbai tasbih */}
    <path
      d="M12 18.6v3.1M10.8 18.9l-.8 2.6M13.2 18.9l.8 2.6"
      stroke="currentColor"
      strokeWidth={1.35}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Ka'bah Al-Musyarrafah 3D lengkap dengan sabuk Kiswah, pintu, dan Hijr Ismail.
 */
export const IconKiblat = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Atap Ka'bah */}
    <path
      d="M12 3.2 19.5 6.8 12 10.3 4.5 6.8 12 3.2Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    {/* Sisi kiri Ka'bah */}
    <path
      d="M4.5 6.8 12 10.3v10.2l-7.5-3.6V6.8Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    {/* Sisi kanan Ka'bah */}
    <path
      d="M12 10.3 19.5 6.8v10.1L12 20.5V10.3Z"
      fill="currentColor"
      fillOpacity="0.46"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    {/* Sabuk Hizam / Kiswah */}
    <path
      d="M4.6 9.5 12 13l7.4-3.5v1.6L12 14.6l-7.4-3.5V9.5Z"
      fill="currentColor"
    />
    {/* Pintu Ka'bah */}
    <path
      d="M15.1 19v-3.1c0-.5.4-.9.8-1.1.4.2.8.6.8 1.1v2.3"
      stroke="currentColor"
      strokeWidth={1.35}
      strokeLinecap="round"
    />
    {/* Hijr Ismail */}
    <path
      d="M2.6 18.6c1.2 1.6 3 2.5 5.1 2.5"
      stroke="currentColor"
      strokeOpacity="0.65"
      strokeWidth={1.35}
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Masjid berkubah dengan hilal, dua menara, dan pintu mihrab.
 */
export const IconMasjid = ({
  size = 22,
  strokeWidth = DEFAULT_STROKE,
  color,
  style,
  ...rest
}: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ color, flexShrink: 0, ...style }}
    aria-hidden="true"
    {...rest}
  >
    {/* Hilal & tiang kubah */}
    <path
      d="M12 2.1a1.3 1.3 0 0 0-.4 2.2.95.95 0 0 1 .7-1.6c.15 0 .3.04.42.1A1.25 1.25 0 0 0 12 2.1Z"
      fill="currentColor"
    />
    <path d="M12 3.8v1.2" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
    {/* Kubah utama */}
    <path
      d="M7.1 11.2c0-3 2.1-5.2 4.9-6.2 2.8 1 4.9 3.2 4.9 6.2H7.1Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    {/* Menara kiri & kanan */}
    <path
      d="M3.4 10.6 4.5 7.4l1.1 3.2M3.4 10.6v9.8M5.6 10.6v9.8M18.4 10.6l1.1-3.2 1.1 3.2M18.4 10.6v9.8M20.6 10.6v9.8"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Bangunan & pintu mihrab */}
    <path
      d="M6.4 11.2h11.2v9.2H6.4z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <path
      d="M10.1 20.4v-4.1c0-1.2.8-2.2 1.9-2.6 1.1.4 1.9 1.4 1.9 2.6v4.1"
      fill="currentColor"
      fillOpacity="0.34"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Pelataran masjid */}
    <path d="M2.2 20.4h19.6" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
  </svg>
);

const ICON_MAP: Record<string, React.ComponentType<IconProps>> = {
  'ri-ancient-pavilion-line': IconShalat,
  'ri-book-open-line': IconQuran,
  'ri-book-open-fill': IconQuran,
  'ri-sparkling-line': IconDzikir,
  'ri-sparkling-2-line': IconDzikir,
  'ri-sparkling-2-fill': IconDzikir,
  'ri-moon-clear-line': IconMoonClear,
  'ri-moon-clear-fill': IconMoonClear,
  'ri-moon-line': IconPuasa,
  'ri-moon-fill': IconPuasa,
  'ri-moon-foggy-line': IconMoonClear,
  'ri-haze-line': IconSun,
  'ri-sun-foggy-line': IconSun,
  'ri-sun-cloudy-line': IconMoonClear,
  'ri-hand-heart-line': HandHeart as React.ComponentType<IconProps>,
  'ri-sun-line': IconSun,
  'ri-sun-fill': IconSun,
  'ri-calendar-line': Calendar as React.ComponentType<IconProps>,
  'ri-calendar-2-line': IconCalendar,
  'ri-calendar-check-line': CalendarCheck as React.ComponentType<IconProps>,
  'ri-donut-chart-line': IconTasbihBead,
  'ri-compass-3-line': IconKiblat,
  'ri-mosque-line': IconMasjid,
  'ri-heart-3-line': Heart as React.ComponentType<IconProps>,
  'ri-shield-check-line': ShieldCheck as React.ComponentType<IconProps>,
  'ri-leaf-line': Feather as React.ComponentType<IconProps>,
  'ri-checkbox-circle-fill': CheckCircle2 as React.ComponentType<IconProps>,
  'ri-checkbox-circle-line': CheckCircle2 as React.ComponentType<IconProps>,
  'ri-arrow-left-line': ArrowLeft as React.ComponentType<IconProps>,
  'ri-arrow-right-line': ArrowRight as React.ComponentType<IconProps>,
  'ri-arrow-left-s-line': ChevronLeft as React.ComponentType<IconProps>,
  'ri-arrow-right-s-line': ChevronRight as React.ComponentType<IconProps>,
  'ri-arrow-down-s-line': ChevronDown as React.ComponentType<IconProps>,
  'ri-arrow-up-s-line': ChevronUp as React.ComponentType<IconProps>,
  'ri-settings-3-line': Settings as React.ComponentType<IconProps>,
  'ri-sliders-horizontal': SlidersHorizontal as React.ComponentType<IconProps>,
  'ri-notification-3-fill': Bell as React.ComponentType<IconProps>,
  'ri-notification-3-line': Bell as React.ComponentType<IconProps>,
  'ri-notification-off-line': BellOff as React.ComponentType<IconProps>,
  'ri-map-pin-2-fill': MapPin as React.ComponentType<IconProps>,
  'ri-map-pin-2-line': MapPin as React.ComponentType<IconProps>,
  'ri-smartphone-line': Smartphone as React.ComponentType<IconProps>,
  'ri-close-line': X as React.ComponentType<IconProps>,
  'ri-apps-2-line': LayoutGrid as React.ComponentType<IconProps>,
  'ri-search-line': Search as React.ComponentType<IconProps>,
  'ri-question-line': HelpCircle as React.ComponentType<IconProps>,
  'ri-time-line': Timer as React.ComponentType<IconProps>,
  'ri-timer-line': Timer as React.ComponentType<IconProps>,
  'ri-group-line': Users as React.ComponentType<IconProps>,
  'ri-fire-line': Flame as React.ComponentType<IconProps>,
  'ri-fire-fill': Flame as React.ComponentType<IconProps>,
  'ri-check-line': Check as React.ComponentType<IconProps>,
  'ri-check-double-line': CheckCheck as React.ComponentType<IconProps>,
  'ri-forbid-2-line': Ban as React.ComponentType<IconProps>,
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
  const IconComp = ICON_MAP[name];
  if (IconComp) {
    return (
      <IconComp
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
