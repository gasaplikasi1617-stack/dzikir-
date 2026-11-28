import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  INDONESIAN_CITIES,
  detectGpsLocation,
  getStoredLocation,
  saveLocation,
  subscribeLocationChange,
  type UserLocation,
} from '../utils/prayerAndHijri';
import {
  getCardinalLabel,
  getDistanceToKaabaKm,
  getQiblaBearing,
  getWestNorthReference,
  normalizeAngleDelta,
  stepContinuousAngle,
} from '../utils/qibla';

type CompassMode = 'sensor' | 'manual';
type SensorStatus =
  | 'checking'
  | 'active'
  | 'needs-permission'
  | 'denied'
  | 'unavailable';

interface WebkitDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationConstructorWithPerm {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const ALIGN_THRESHOLD_DEG = 4;

const CARDINAL_POINTS: Array<{ label: string; deg: number; major: boolean }> = [
  { label: 'U', deg: 0, major: true },
  { label: 'TL', deg: 45, major: false },
  { label: 'T', deg: 90, major: true },
  { label: 'TG', deg: 135, major: false },
  { label: 'S', deg: 180, major: true },
  { label: 'BD', deg: 225, major: false },
  { label: 'B', deg: 270, major: true },
  { label: 'BL', deg: 315, major: false },
];

const DEGREE_TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

function getScreenAngleOffset(): number {
  if (typeof window === 'undefined') return 0;
  const angle = window.screen?.orientation?.angle;
  return typeof angle === 'number' ? angle : 0;
}

function extractCompassHeading(ev: DeviceOrientationEvent): number | null {
  const webkitEv = ev as WebkitDeviceOrientationEvent;
  if (
    typeof webkitEv.webkitCompassHeading === 'number' &&
    !Number.isNaN(webkitEv.webkitCompassHeading)
  ) {
    return ((webkitEv.webkitCompassHeading % 360) + 360) % 360;
  }

  if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
    const raw = 360 - ev.alpha + getScreenAngleOffset();
    return ((raw % 360) + 360) % 360;
  }

  return null;
}

function hasIosPermissionApi(): boolean {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
  const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPerm;
  return typeof ctor?.requestPermission === 'function';
}

export function ArahKiblatPage() {
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [locating, setLocating] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);

  const qiblaBearing = useMemo(
    () => getQiblaBearing(location.lat, location.lng),
    [location.lat, location.lng]
  );
  const distanceKm = useMemo(
    () => getDistanceToKaabaKm(location.lat, location.lng),
    [location.lat, location.lng]
  );
  const cardinalLabel = useMemo(() => getCardinalLabel(qiblaBearing), [qiblaBearing]);
  const westNorthRef = useMemo(() => getWestNorthReference(qiblaBearing), [qiblaBearing]);

  const [mode, setMode] = useState<CompassMode>('sensor');
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>(() =>
    hasIosPermissionApi() ? 'needs-permission' : 'checking'
  );
  const [permissionGranted, setPermissionGranted] = useState(() => !hasIosPermissionApi());
  const [sensorIsAbsolute, setSensorIsAbsolute] = useState(false);

  // Raw 0..360 heading and continuous smoothed angle so CSS never wraps 359 -> 1 backwards
  const [rawHeading, setRawHeading] = useState<number>(() => Math.round(qiblaBearing));
  const [continuousHeading, setContinuousHeading] = useState<number>(() => Math.round(qiblaBearing));
  const continuousRef = useRef(continuousHeading);
  continuousRef.current = continuousHeading;

  const hasAbsoluteRef = useRef(false);
  const receivedEventRef = useRef(false);
  const wasAlignedRef = useRef(false);

  useEffect(() => {
    return subscribeLocationChange(() => setLocation(getStoredLocation()));
  }, []);

  const updateHeading = useCallback((nextMod360: number) => {
    const normalized = ((nextMod360 % 360) + 360) % 360;
    const stepped = stepContinuousAngle(continuousRef.current, normalized);
    continuousRef.current = stepped;
    setRawHeading(normalized);
    setContinuousHeading(stepped);
  }, []);

  // Listen to device compass sensors when in 'sensor' mode and permitted
  useEffect(() => {
    if (mode !== 'sensor') return;
    if (!permissionGranted) {
      setSensorStatus(hasIosPermissionApi() ? 'needs-permission' : 'unavailable');
      return;
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorStatus('unavailable');
      setMode('manual');
      return;
    }

    hasAbsoluteRef.current = false;
    receivedEventRef.current = false;
    setSensorStatus('checking');

    const handleAbsolute = (ev: Event) => {
      const heading = extractCompassHeading(ev as DeviceOrientationEvent);
      if (heading === null) return;
      hasAbsoluteRef.current = true;
      receivedEventRef.current = true;
      setSensorIsAbsolute(true);
      setSensorStatus('active');
      updateHeading(heading);
    };

    const handleOrientation = (ev: DeviceOrientationEvent) => {
      if (hasAbsoluteRef.current) return;
      const heading = extractCompassHeading(ev);
      if (heading === null) return;
      receivedEventRef.current = true;
      const isAbs =
        ev.absolute === true ||
        typeof (ev as WebkitDeviceOrientationEvent).webkitCompassHeading === 'number';
      setSensorIsAbsolute(isAbs);
      setSensorStatus('active');
      updateHeading(heading);
    };

    window.addEventListener('deviceorientationabsolute', handleAbsolute);
    window.addEventListener('deviceorientation', handleOrientation);

    // Desktop / sensorless devices do not emit orientation values: gracefully switch to manual
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedEventRef.current) {
        setSensorStatus('unavailable');
        setMode('manual');
      }
    }, 1500);

    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('deviceorientationabsolute', handleAbsolute);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [mode, permissionGranted, updateHeading]);

  const handleRequestSensorPermission = async () => {
    navigator.vibrate?.(10);
    if (!hasIosPermissionApi()) {
      setPermissionGranted(true);
      setMode('sensor');
      return;
    }
    try {
      const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPerm;
      const result = await ctor.requestPermission?.();
      if (result === 'granted') {
        setPermissionGranted(true);
        setMode('sensor');
        setSensorStatus('checking');
      } else {
        setSensorStatus('denied');
        setMode('manual');
        showToast(
          'Izin Sensor Ditolak',
          'Gunakan penggeser manual di bawah untuk melihat arah kiblat.',
          2600
        );
      }
    } catch {
      setSensorStatus('unavailable');
      setMode('manual');
    }
  };

  const handleGpsRefresh = async () => {
    navigator.vibrate?.(10);
    setLocating(true);
    try {
      const next = await detectGpsLocation();
      setLocation(next);
      showToast('Lokasi GPS Diperbarui', `Arah kiblat disesuaikan untuk ${next.name}.`, 2400);
    } catch {
      showToast(
        'Akses GPS Gagal',
        'Aktifkan izin lokasi browser atau pilih kota secara manual.',
        2600
      );
    } finally {
      setLocating(false);
    }
  };

  const handleSelectCity = (city: UserLocation) => {
    navigator.vibrate?.(8);
    saveLocation({ ...city, source: 'city', updatedAt: Date.now() });
    setShowCityPicker(false);
    showToast('Lokasi Diperbarui', `Arah kiblat disetel ke ${city.name}.`, 1800);
  };

  const delta = normalizeAngleDelta(qiblaBearing, rawHeading);
  const absDelta = Math.abs(delta);
  const isAligned = absDelta <= ALIGN_THRESHOLD_DEG;

  useEffect(() => {
    if (isAligned && !wasAlignedRef.current) {
      navigator.vibrate?.(25);
    }
    wasAlignedRef.current = isAligned;
  }, [isAligned]);

  const guidance = isAligned
    ? {
        title: 'Tepat Menghadap Kiblat',
        sub: `Selisih ${absDelta.toFixed(1)}° · Lurus ke arah atas perangkat`,
        icon: 'ri-checkbox-circle-fill',
        bg: '#059669',
        text: '#FFFFFF',
      }
    : delta > 0
      ? {
          title: `Putar ke Kanan ${Math.round(absDelta)}°`,
          sub: 'Arahkan bagian atas HP searah jarum jam hingga panah sejajar',
          icon: 'ri-clockwise-2-line',
          bg: '#FFFFFF',
          text: NAVY,
        }
      : {
          title: `Putar ke Kiri ${Math.round(absDelta)}°`,
          sub: 'Arahkan bagian atas HP berlawanan jarum jam hingga panah sejajar',
          icon: 'ri-anticlockwise-2-line',
          bg: '#FFFFFF',
          text: NAVY,
        };

  return (
    <PageShell
      title="Arah Kiblat"
      bgClass="bg-gray-100"
      actions={
        <button
          type="button"
          disabled={locating}
          onClick={() => void handleGpsRefresh()}
          aria-label="Perbarui lokasi GPS"
          title="Perbarui lokasi GPS"
          className="p-2 text-white/90 active:bg-white/10 disabled:opacity-60"
        >
          <i
            className={locating ? 'ri-loader-4-line animate-spin' : 'ri-crosshair-2-line'}
            style={{ fontSize: 19, color: GOLD }}
          />
        </button>
      }
    >
      <div className="space-y-3.5 p-4 pb-24">
        {/* Location Bar */}
        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${NAVY}12` }}
            >
              <i className="ri-map-pin-2-fill" style={{ fontSize: 20, color: NAVY }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                  {location.name}
                </p>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={
                    location.source === 'gps'
                      ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                      : { backgroundColor: '#EEF3F9', color: NAVY }
                  }
                >
                  {location.source === 'gps' ? 'GPS' : 'Manual'}
                </span>
              </div>
              <p className="truncate text-[11px] tabular-nums text-gray-500">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCityPicker((v) => !v)}
              className="shrink-0 rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs font-bold active:scale-95"
              style={{ color: NAVY }}
            >
              Kota
            </button>
            <button
              type="button"
              disabled={locating}
              onClick={() => void handleGpsRefresh()}
              className="flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
              style={{ backgroundColor: NAVY }}
            >
              <i
                className={locating ? 'ri-loader-4-line animate-spin' : 'ri-crosshair-2-line'}
                style={{ fontSize: 14, color: GOLD }}
              />
              <span>{locating ? 'GPS…' : 'GPS'}</span>
            </button>
          </div>

          {showCityPicker && (
            <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-gray-100 pt-3">
              {INDONESIAN_CITIES.map((city) => {
                const selected = city.name === location.name && location.source !== 'gps';
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => handleSelectCity(city)}
                    className="truncate rounded-xl px-2 py-2 text-xs font-bold active:scale-95"
                    style={
                      selected
                        ? { backgroundColor: NAVY, color: '#fff' }
                        : { backgroundColor: '#f3f4f6', color: '#374151' }
                    }
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mode Switch + iOS Sensor Permission */}
        <div className="flex rounded-xl bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(8);
              if (hasIosPermissionApi() && !permissionGranted) {
                void handleRequestSensorPermission();
              } else {
                setMode('sensor');
              }
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition-colors"
            style={
              mode === 'sensor'
                ? { backgroundColor: NAVY, color: '#fff' }
                : { color: '#6b7280' }
            }
          >
            <i className="ri-compass-3-line" style={{ fontSize: 15 }} />
            Sensor Kompas
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(8);
              setMode('manual');
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold transition-colors"
            style={
              mode === 'manual'
                ? { backgroundColor: NAVY, color: '#fff' }
                : { color: '#6b7280' }
            }
          >
            <i className="ri-drag-move-2-line" style={{ fontSize: 15 }} />
            Putar Manual
          </button>
        </div>

        {mode === 'sensor' && sensorStatus === 'needs-permission' && (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
            <i className="ri-compass-3-line shrink-0 text-amber-700" style={{ fontSize: 22 }} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-amber-950">Aktifkan Sensor Kompas</p>
              <p className="text-[11px] leading-snug text-amber-800">
                Perangkat memerlukan izin akses sensor orientasi untuk memutar kompas otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestSensorPermission()}
              className="shrink-0 rounded-xl px-3 py-2 text-xs font-black text-white active:scale-95"
              style={{ backgroundColor: NAVY }}
            >
              Izinkan
            </button>
          </div>
        )}

        {/* Live Alignment Guidance Banner */}
        <div
          className="flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-sm transition-colors"
          style={{
            backgroundColor: guidance.bg,
            color: guidance.text,
            borderColor: isAligned ? '#059669' : 'rgba(30,58,95,0.14)',
          }}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: isAligned ? 'rgba(255,255,255,0.22)' : `${GOLD}2E`,
              color: isAligned ? '#FFFFFF' : NAVY,
            }}
          >
            <i className={guidance.icon} style={{ fontSize: 21 }} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black leading-tight">{guidance.title}</p>
            <p
              className="mt-0.5 text-[11px] leading-snug"
              style={{ color: isAligned ? 'rgba(255,255,255,0.9)' : '#6b7280' }}
            >
              {guidance.sub}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <span
              className="block text-base font-black tabular-nums leading-none"
              style={{ color: isAligned ? '#FFFFFF' : NAVY }}
            >
              {Math.round(rawHeading)}°
            </span>
            <span
              className="text-[10px] font-semibold"
              style={{ color: isAligned ? 'rgba(255,255,255,0.85)' : '#6b7280' }}
            >
              Arah HP
            </span>
          </div>
        </div>

        {/* Interactive Compass Card */}
        <div
          className="relative flex flex-col items-center rounded-3xl px-4 pb-5 pt-4 text-white shadow-md"
          style={{
            background: isAligned
              ? 'linear-gradient(155deg, #064E3B, #047857 58%, #065F46)'
              : `linear-gradient(155deg, #0D1A2C, ${NAVY} 62%, #2B507A)`,
            transition: 'background 300ms ease',
          }}
        >
          {/* Fixed top phone pointer */}
          <div className="mb-1.5 flex flex-col items-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
              Arah Atas HP
            </span>
            <svg width="22" height="14" viewBox="0 0 22 14" className="mt-0.5">
              <polygon
                points="11,1 20,13 2,13"
                fill={isAligned ? '#34D399' : GOLD}
              />
            </svg>
          </div>

          {/* Rotating Compass Dial */}
          <div className="relative h-[268px] w-[268px] select-none">
            <svg
              viewBox="0 0 280 280"
              className="h-full w-full"
              style={{
                transform: `rotate(${-continuousHeading}deg)`,
                transition: mode === 'sensor' ? 'transform 140ms linear' : 'transform 180ms ease-out',
              }}
              aria-label={`Kompas arah kiblat ${qiblaBearing.toFixed(1)} derajat`}
            >
              {/* Outer Ring */}
              <circle
                cx="140"
                cy="140"
                r="132"
                fill="rgba(255,255,255,0.06)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="2"
              />
              <circle
                cx="140"
                cy="140"
                r="104"
                fill="rgba(10,20,36,0.36)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1.5"
              />

              {/* Degree Ticks */}
              {DEGREE_TICKS.map((deg) => {
                const isMajor = deg % 30 === 0;
                const isMid = deg % 15 === 0;
                const y1 = isMajor ? 14 : isMid ? 17 : 20;
                const y2 = 26;
                return (
                  <line
                    key={deg}
                    x1="140"
                    y1={y1}
                    x2="140"
                    y2={y2}
                    stroke={
                      deg === 0
                        ? '#F87171'
                        : isMajor
                          ? 'rgba(255,255,255,0.75)'
                          : 'rgba(255,255,255,0.28)'
                    }
                    strokeWidth={isMajor ? 2 : 1}
                    transform={`rotate(${deg} 140 140)`}
                  />
                );
              })}

              {/* Cardinal Labels */}
              {CARDINAL_POINTS.map((pt) => {
                const rad = ((pt.deg - 90) * Math.PI) / 180;
                const r = 84;
                const x = 140 + r * Math.cos(rad);
                const y = 140 + r * Math.sin(rad);
                const isNorth = pt.deg === 0;
                return (
                  <text
                    key={pt.label}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isNorth ? '#FCA5A5' : pt.major ? '#FFFFFF' : 'rgba(255,255,255,0.62)'}
                    fontSize={pt.major ? 14 : 10}
                    fontWeight={pt.major ? 800 : 600}
                    transform={`rotate(${continuousHeading} ${x} ${y})`}
                  >
                    {pt.label}
                  </text>
                );
              })}

              {/* Qibla Bearing Ray + Ka'bah Marker rotated on dial to exact bearing */}
              <g transform={`rotate(${qiblaBearing} 140 140)`}>
                {/* Subtle Qibla Cone */}
                <path
                  d="M140 140 L124 38 A104 104 0 0 1 156 38 Z"
                  fill={isAligned ? 'rgba(52, 211, 153, 0.24)' : 'rgba(232, 185, 48, 0.2)'}
                />
                {/* Main Needle */}
                <line
                  x1="140"
                  y1="140"
                  x2="140"
                  y2="46"
                  stroke={isAligned ? '#34D399' : GOLD}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                {/* Tail Counter-Needle */}
                <line
                  x1="140"
                  y1="140"
                  x2="140"
                  y2="178"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Arrow Head */}
                <polygon
                  points="140,34 131,52 149,52"
                  fill={isAligned ? '#34D399' : GOLD}
                />

                {/* Ka'bah Icon at the rim */}
                <g transform="translate(125, 4)">
                  <rect
                    x="0"
                    y="0"
                    width="30"
                    height="30"
                    rx="7"
                    fill="#111827"
                    stroke={isAligned ? '#34D399' : GOLD}
                    strokeWidth="2"
                  />
                  {/* Kiswah gold band */}
                  <rect x="3" y="8" width="24" height="3.5" fill={GOLD} />
                  {/* Ka'bah door */}
                  <rect x="13" y="16" width="5" height="9" rx="1" fill={GOLD} />
                </g>
              </g>

              {/* Center Pivot */}
              <circle cx="140" cy="140" r="9" fill="#FFFFFF" />
              <circle cx="140" cy="140" r="4.5" fill={isAligned ? '#059669' : NAVY} />
            </svg>
          </div>

          {/* Sensor status footer line */}
          <p className="mt-2 text-center text-[11px] text-white/75">
            {mode === 'manual'
              ? sensorStatus === 'unavailable'
                ? 'Sensor kompas tidak tersedia di perangkat ini · Mode putar manual'
                : 'Mode simulasi manual aktif · Geser pengatur arah di bawah'
              : sensorStatus === 'active'
                ? sensorIsAbsolute
                  ? 'Sensor kompas absolut aktif · Sejajarkan ikon Ka’bah ke panah atas'
                  : 'Sensor orientasi aktif · Kalibrasi angka 8 bila arah bergeser'
                : 'Membaca sensor kompas perangkat…'}
          </p>
        </div>

        {/* Manual Rotation Controls (always usable when in Manual mode) */}
        {mode === 'manual' && (
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold" style={{ color: NAVY }}>
                Putar Arah Perangkat (Simulasi)
              </p>
              <span className="text-xs font-black tabular-nums" style={{ color: NAVY }}>
                {Math.round(rawHeading)}° ({getCardinalLabel(rawHeading)})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              step={1}
              value={Math.round(rawHeading)}
              onChange={(e) => updateHeading(Number(e.target.value))}
              aria-label="Putar arah hadap kompas manual"
              className="mt-3 w-full accent-[#1E3A5F]"
            />
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => updateHeading(0)}
                className="rounded-xl bg-gray-100 py-2 text-[11px] font-bold text-gray-700 active:scale-95"
              >
                Utara (0°)
              </button>
              <button
                type="button"
                onClick={() => updateHeading(270)}
                className="rounded-xl bg-gray-100 py-2 text-[11px] font-bold text-gray-700 active:scale-95"
              >
                Barat (270°)
              </button>
              <button
                type="button"
                onClick={() => updateHeading(Math.round(qiblaBearing))}
                className="rounded-xl py-2 text-[11px] font-black active:scale-95"
                style={{ backgroundColor: `${GOLD}33`, color: NAVY }}
              >
                Hadap Kiblat
              </button>
            </div>
          </div>
        )}

        {/* Qibla Angle & Distance Metrics */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold text-gray-500">Sudut Arah Kiblat</p>
            <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: NAVY }}>
              {qiblaBearing.toFixed(1)}°
            </p>
            <p className="mt-0.5 text-[11px] font-bold" style={{ color: '#059669' }}>
              {cardinalLabel}
            </p>
            <p className="mt-1 text-[10px] leading-snug text-gray-500">{westNorthRef}</p>
          </div>

          <div className="rounded-2xl bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold text-gray-500">Jarak ke Ka&apos;bah</p>
            <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: NAVY }}>
              {distanceKm.toLocaleString('id-ID')}
              <span className="ml-1 text-xs font-bold text-gray-500">km</span>
            </p>
            <p className="mt-0.5 text-[11px] font-bold text-gray-600">Masjidil Haram</p>
            <p className="mt-1 text-[10px] leading-snug text-gray-500">
              Makkah Al-Mukarramah
            </p>
          </div>
        </div>

        {/* Calibration Tip */}
        <div
          className="flex items-start gap-3 rounded-2xl border bg-white p-3.5 shadow-sm"
          style={{ borderColor: 'rgba(30,58,95,0.1)' }}
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${GOLD}26`, color: NAVY }}
          >
            <i className="ri-refresh-line" style={{ fontSize: 18 }} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold" style={{ color: NAVY }}>
              Tips Akurasi &amp; Kalibrasi Kompas
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">
              Pegang ponsel mendatar, jauhkan dari casing magnet atau benda logam, lalu gerakkan
              membentuk pola angka 8 perlahan agar sensor kompas lebih akurat.
            </p>
          </div>
        </div>
      </div>

      <TrackerFab current="kiblat" />
    </PageShell>
  );
}
