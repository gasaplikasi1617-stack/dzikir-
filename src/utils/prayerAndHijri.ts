import { CalculationMethod, Coordinates, Madhab, PrayerTimes, type CalculationParameters } from 'adhan';

export interface UserLocation {
  lat: number;
  lng: number;
  name: string;
  isFallback?: boolean;
  source?: 'gps' | 'city';
  updatedAt?: number;
}

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ScheduleRowKey = 'imsak' | PrayerKey | 'sunrise';
export type CalculationMethodId = 'singapore' | 'mwl' | 'umm_al_qura' | 'egyptian' | 'isna';
export type MadhabId = 'shafi' | 'hanafi';
export type AdzanSoundId = 'alafasy' | 'makkah' | 'madinah' | 'chime' | 'silent';

export interface AdzanSettings {
  enabled: boolean;
  method: CalculationMethodId;
  madhab: MadhabId;
  offsetMinutes: number;
  soundId: AdzanSoundId;
  volume: number;
  vibrate: boolean;
  browserNotification: boolean;
  prayers: Record<PrayerKey, boolean>;
}

export interface PrayerScheduleItem {
  key: ScheduleRowKey;
  label: string;
  arabicLabel: string;
  time: Date;
  isAdzanPrayer: boolean;
  icon: string;
}

export const DEFAULT_ADZAN_SETTINGS: AdzanSettings = {
  enabled: true,
  method: 'singapore',
  madhab: 'shafi',
  offsetMinutes: 0,
  soundId: 'alafasy',
  volume: 1,
  vibrate: true,
  browserNotification: true,
  prayers: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
};

export const CALCULATION_METHODS: Array<{
  id: CalculationMethodId;
  label: string;
  desc: string;
}> = [
  { id: 'singapore', label: 'Kemenag RI / MABIMS', desc: 'Subuh 20° · Isya 18° (Standar Indonesia)' },
  { id: 'mwl', label: 'Muslim World League', desc: 'Subuh 18° · Isya 17°' },
  { id: 'umm_al_qura', label: 'Umm Al-Qura (Makkah)', desc: 'Subuh 18.5° · Isya 90 mnt' },
  { id: 'egyptian', label: 'Egyptian General Authority', desc: 'Subuh 19.5° · Isya 17.5°' },
  { id: 'isna', label: 'ISNA (Amerika Utara)', desc: 'Subuh 15° · Isya 15°' },
];

export const INDONESIAN_CITIES: UserLocation[] = [
  { name: 'Jakarta', lat: -6.2088, lng: 106.8456, source: 'city' },
  { name: 'Bandung', lat: -6.9175, lng: 107.6191, source: 'city' },
  { name: 'Surabaya', lat: -7.2575, lng: 112.7521, source: 'city' },
  { name: 'Yogyakarta', lat: -7.7956, lng: 110.3695, source: 'city' },
  { name: 'Semarang', lat: -6.9667, lng: 110.4167, source: 'city' },
  { name: 'Medan', lat: 3.5952, lng: 98.6722, source: 'city' },
  { name: 'Makassar', lat: -5.1477, lng: 119.4327, source: 'city' },
  { name: 'Denpasar', lat: -8.6705, lng: 115.2126, source: 'city' },
  { name: 'Palembang', lat: -2.9761, lng: 104.7754, source: 'city' },
  { name: 'Balikpapan', lat: -1.2379, lng: 116.8529, source: 'city' },
  { name: 'Banda Aceh', lat: 5.5483, lng: 95.3238, source: 'city' },
  { name: 'Padang', lat: -0.9471, lng: 100.4172, source: 'city' },
];

const LOCATION_STORAGE_KEY = 'selected_location';
const HIJRI_OFFSET_KEY = 'hijri_offset';
const ADZAN_SETTINGS_KEY = 'adzan_settings_v1';

const DEFAULT_LOCATION: UserLocation = {
  lat: -6.2088,
  lng: 106.8456,
  name: 'Jakarta',
  isFallback: true,
  source: 'city',
};

const locationListeners = new Set<() => void>();
const settingsListeners = new Set<() => void>();

export function subscribeLocationChange(fn: () => void): () => void {
  locationListeners.add(fn);
  return () => {
    locationListeners.delete(fn);
  };
}

export function subscribeAdzanSettings(fn: () => void): () => void {
  settingsListeners.add(fn);
  return () => {
    settingsListeners.delete(fn);
  };
}

export function getStoredLocation(): UserLocation {
  if (typeof window === 'undefined') return DEFAULT_LOCATION;
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return {
          lat: parsed.lat,
          lng: parsed.lng,
          name: parsed.name || 'Lokasi Anda',
          isFallback: false,
          source: parsed.source === 'gps' ? 'gps' : 'city',
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : undefined,
        };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_LOCATION;
}

export function saveLocation(loc: UserLocation): void {
  try {
    localStorage.setItem(
      LOCATION_STORAGE_KEY,
      JSON.stringify({
        lat: loc.lat,
        lng: loc.lng,
        name: loc.name,
        source: loc.source ?? 'city',
        updatedAt: loc.updatedAt ?? Date.now(),
      })
    );
  } catch {
    // ignore
  }
  locationListeners.forEach((fn) => fn());
}

export function getAdzanSettings(): AdzanSettings {
  if (typeof window === 'undefined') return DEFAULT_ADZAN_SETTINGS;
  try {
    const raw = localStorage.getItem(ADZAN_SETTINGS_KEY);
    if (!raw) return DEFAULT_ADZAN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AdzanSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_ADZAN_SETTINGS.enabled,
      method: parsed.method ?? DEFAULT_ADZAN_SETTINGS.method,
      madhab: parsed.madhab === 'hanafi' ? 'hanafi' : 'shafi',
      offsetMinutes:
        typeof parsed.offsetMinutes === 'number' && Number.isFinite(parsed.offsetMinutes)
          ? Math.max(-15, Math.min(15, Math.round(parsed.offsetMinutes)))
          : 0,
      soundId: parsed.soundId ?? DEFAULT_ADZAN_SETTINGS.soundId,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 1,
      vibrate: typeof parsed.vibrate === 'boolean' ? parsed.vibrate : DEFAULT_ADZAN_SETTINGS.vibrate,
      browserNotification:
        typeof parsed.browserNotification === 'boolean'
          ? parsed.browserNotification
          : DEFAULT_ADZAN_SETTINGS.browserNotification,
      prayers: {
        ...DEFAULT_ADZAN_SETTINGS.prayers,
        ...(parsed.prayers ?? {}),
      },
    };
  } catch {
    return DEFAULT_ADZAN_SETTINGS;
  }
}

export function saveAdzanSettings(next: AdzanSettings): void {
  try {
    localStorage.setItem(ADZAN_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  settingsListeners.forEach((fn) => fn());
}

function getDistanceSq(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = lat1 - lat2;
  const dLng = lng1 - lng2;
  return dLat * dLat + dLng * dLng;
}

export function findNearestCity(lat: number, lng: number): UserLocation {
  let best = INDONESIAN_CITIES[0];
  let bestDist = Infinity;
  for (const city of INDONESIAN_CITIES) {
    const d = getDistanceSq(lat, lng, city.lat, city.lng);
    if (d < bestDist) {
      bestDist = d;
      best = city;
    }
  }
  return best;
}

const CITY_ABBREVIATIONS: Record<string, string> = {
  'jakarta selatan': 'Jaksel',
  'jakarta pusat': 'Jakpus',
  'jakarta barat': 'Jakbar',
  'jakarta timur': 'Jaktim',
  'jakarta utara': 'Jakut',
  'tangerang selatan': 'Tangsel',
  'yogyakarta': 'Yogya',
  'di yogyakarta': 'Yogya',
  'daerah istimewa yogyakarta': 'Yogya',
  'daerah khusus ibukota jakarta': 'Jakarta',
  'dki jakarta': 'Jakarta',
  'banda aceh': 'B. Aceh',
  'bandar lampung': 'B. Lampung',
  'balikpapan': 'Bpn',
  'banjarmasin': 'Bjm',
  'pekanbaru': 'Pku',
  'palembang': 'Plg',
  'tasikmalaya': 'Tasik',
  'purwokerto': 'Pwt',
  'probolinggo': 'Probolinggo',
  'tanjung pinang': 'Tj. Pinang',
  'pangkal pinang': 'P. Pinang',
};

export function formatCityDisplayName(loc: UserLocation): string {
  let cleaned = (loc.name || '')
    .replace(/\s*\(GPS\)\s*$/i, '')
    .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^daerah khusus ibukota jakarta$/i.test(cleaned)) {
    cleaned = 'Jakarta';
  }
  if (!cleaned || /^GPS\s+[-.\d]/i.test(cleaned)) {
    return findNearestCity(loc.lat, loc.lng).name;
  }
  return cleaned;
}

export function formatShortCityName(loc: UserLocation): string {
  let raw = (loc.name || '').trim();
  if (!raw || /^GPS\s+[-.\d]/i.test(raw)) {
    raw = findNearestCity(loc.lat, loc.lng).name;
  }
  raw = raw
    .replace(/\s*\(GPS\)\s*$/i, '')
    .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = raw.toLowerCase();
  if (CITY_ABBREVIATIONS[lower]) {
    return CITY_ABBREVIATIONS[lower];
  }
  if (raw.length <= 10) {
    return raw;
  }
  const parts = raw.split(' ');
  if (parts.length >= 2) {
    const shortened = `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
    if (shortened.length <= 10) return shortened;
    return `${parts[0][0]}. ${parts[1].slice(0, 7)}`;
  }
  return `${raw.slice(0, 8)}…`;
}

async function resolveGpsPlaceName(lat: number, lng: number): Promise<string> {
  try {
    const serverRes = await fetch(
      `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (
      serverRes.ok &&
      (serverRes.headers.get('content-type') ?? '').toLowerCase().includes('application/json')
    ) {
      const json = (await serverRes.json()) as { name?: string };
      const cleaned = (json.name ?? '').trim();
      if (cleaned) return cleaned;
    }
  } catch {
    // fallback to client BigDataCloud/Nominatim
  }

  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
      };
      const place = (json.city || json.locality || json.principalSubdivision || '')
        .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
        .trim();
      if (place) return place;
    }
  } catch {
    // offline or timeout
  }

  const nearest = findNearestCity(lat, lng);
  if (getDistanceSq(lat, lng, nearest.lat, nearest.lng) <= 1.5) {
    return nearest.name;
  }
  return `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
}

export async function detectGpsLocation(): Promise<UserLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('GPS tidak didukung oleh browser perangkat ini.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  });

  const lat = position.coords.latitude;
  const lng = position.coords.longitude;
  const name = await resolveGpsPlaceName(lat, lng);
  const loc: UserLocation = {
    lat,
    lng,
    name,
    isFallback: false,
    source: 'gps',
    updatedAt: Date.now(),
  };
  saveLocation(loc);
  return loc;
}

let silentGpsPromise: Promise<UserLocation | null> | null = null;

export async function autoDetectGpsIfNeeded(): Promise<UserLocation | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  const current = getStoredLocation();
  const isFreshGps =
    current.source === 'gps' &&
    typeof current.updatedAt === 'number' &&
    Date.now() - current.updatedAt < 15 * 60_000 &&
    !/\(GPS\)/i.test(current.name);
  if (isFreshGps) return current;

  if (!silentGpsPromise) {
    silentGpsPromise = detectGpsLocation()
      .catch(() => null)
      .finally(() => {
        silentGpsPromise = null;
      });
  }
  return silentGpsPromise;
}

function buildCalculationParams(settings: AdzanSettings): CalculationParameters {
  let params: CalculationParameters;
  switch (settings.method) {
    case 'mwl':
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 'umm_al_qura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'isna':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'singapore':
    default:
      params = CalculationMethod.Singapore();
      break;
  }
  params.madhab = settings.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  if (settings.offsetMinutes !== 0) {
    params.adjustments.fajr = settings.offsetMinutes;
    params.adjustments.sunrise = settings.offsetMinutes;
    params.adjustments.dhuhr = settings.offsetMinutes;
    params.adjustments.asr = settings.offsetMinutes;
    params.adjustments.maghrib = settings.offsetMinutes;
    params.adjustments.isha = settings.offsetMinutes;
  }
  return params;
}

export function getPrayerTimes(
  lat: number,
  lng: number,
  date: Date,
  settingsOverride?: AdzanSettings
): PrayerTimes {
  const settings = settingsOverride ?? getAdzanSettings();
  return new PrayerTimes(new Coordinates(lat, lng), date, buildCalculationParams(settings));
}

export function getDailyPrayerSchedule(
  loc: UserLocation,
  date: Date,
  settingsOverride?: AdzanSettings
): PrayerScheduleItem[] {
  const times = getPrayerTimes(loc.lat, loc.lng, date, settingsOverride);
  const imsak = new Date(times.fajr.getTime() - 10 * 60_000);
  return [
    {
      key: 'imsak',
      label: 'Imsak',
      arabicLabel: 'الإمساك',
      time: imsak,
      isAdzanPrayer: false,
      icon: 'ri-moon-foggy-line',
    },
    {
      key: 'fajr',
      label: 'Subuh',
      arabicLabel: 'الفجر',
      time: times.fajr,
      isAdzanPrayer: true,
      icon: 'ri-haze-line',
    },
    {
      key: 'sunrise',
      label: 'Terbit',
      arabicLabel: 'الشروق',
      time: times.sunrise,
      isAdzanPrayer: false,
      icon: 'ri-sun-foggy-line',
    },
    {
      key: 'dhuhr',
      label: 'Dzuhur',
      arabicLabel: 'الظهر',
      time: times.dhuhr,
      isAdzanPrayer: true,
      icon: 'ri-sun-line',
    },
    {
      key: 'asr',
      label: 'Ashar',
      arabicLabel: 'العصر',
      time: times.asr,
      isAdzanPrayer: true,
      icon: 'ri-sun-cloudy-line',
    },
    {
      key: 'maghrib',
      label: 'Maghrib',
      arabicLabel: 'المغرب',
      time: times.maghrib,
      isAdzanPrayer: true,
      icon: 'ri-moon-clear-line',
    },
    {
      key: 'isha',
      label: 'Isya',
      arabicLabel: 'العشاء',
      time: times.isha,
      isAdzanPrayer: true,
      icon: 'ri-moon-line',
    },
  ];
}

export function getNextPrayerInfo(
  loc: UserLocation,
  now: Date = new Date(),
  settingsOverride?: AdzanSettings
): {
  current: PrayerScheduleItem;
  next: PrayerScheduleItem;
  remainingMs: number;
  progressPct: number;
} {
  const today = getDailyPrayerSchedule(loc, now, settingsOverride);
  const fardhu = today.filter((p) => p.isAdzanPrayer);
  const nowMs = now.getTime();

  for (let i = 0; i < fardhu.length; i++) {
    if (nowMs < fardhu[i].time.getTime()) {
      const next = fardhu[i];
      let current: PrayerScheduleItem;
      if (i > 0) {
        current = fardhu[i - 1];
      } else {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        const ySchedule = getDailyPrayerSchedule(loc, yesterday, settingsOverride);
        current = ySchedule[ySchedule.length - 1];
      }
      const total = Math.max(1, next.time.getTime() - current.time.getTime());
      const elapsed = Math.max(0, nowMs - current.time.getTime());
      return {
        current,
        next,
        remainingMs: Math.max(0, next.time.getTime() - nowMs),
        progressPct: Math.min(100, Math.round((elapsed / total) * 100)),
      };
    }
  }

  // After Isya -> next is tomorrow's Subuh
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tSchedule = getDailyPrayerSchedule(loc, tomorrow, settingsOverride);
  const nextSubuh = tSchedule.find((p) => p.key === 'fajr')!;
  const ishaToday = fardhu[fardhu.length - 1];
  const total = Math.max(1, nextSubuh.time.getTime() - ishaToday.time.getTime());
  const elapsed = Math.max(0, nowMs - ishaToday.time.getTime());

  return {
    current: ishaToday,
    next: nextSubuh,
    remainingMs: Math.max(0, nextSubuh.time.getTime() - nowMs),
    progressPct: Math.min(100, Math.round((elapsed / total) * 100)),
  };
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatClock(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const HIJRI_MONTHS = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  "Sya'ban",
  'Ramadhan',
  'Syawal',
  'Dzulkaidah',
  'Dzulhijjah',
];

export function getHijriMonthName(month: number): string {
  return HIJRI_MONTHS[month - 1] ?? `Bulan ${month}`;
}

function getHijriOffset(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(localStorage.getItem(HIJRI_OFFSET_KEY) ?? 0);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export function getHijriParts(date: Date = new Date()): { day: number; month: number; year: number } {
  const offset = getHijriOffset();
  const adjusted = new Date(date);
  if (offset !== 0) adjusted.setDate(adjusted.getDate() + offset);
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(adjusted);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { day: pick('day'), month: pick('month'), year: pick('year') };
}

export function formatHijriDate(date: Date = new Date()): string {
  const { day, month, year } = getHijriParts(date);
  return `${day} ${getHijriMonthName(month)} ${year} H`;
}
