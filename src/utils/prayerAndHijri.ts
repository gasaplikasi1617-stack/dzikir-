import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';

export interface UserLocation {
  lat: number;
  lng: number;
  name: string;
  isFallback?: boolean;
}

const LOCATION_STORAGE_KEY = 'selected_location';
const HIJRI_OFFSET_KEY = 'hijri_offset';

const DEFAULT_LOCATION: UserLocation = {
  lat: -6.2088,
  lng: 106.8456,
  name: 'Jakarta',
  isFallback: true,
};

export function getStoredLocation(): UserLocation {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return { lat: parsed.lat, lng: parsed.lng, name: parsed.name || 'Lokasi Anda', isFallback: false };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_LOCATION;
}

export function saveLocation(loc: UserLocation): void {
  localStorage.setItem(
    LOCATION_STORAGE_KEY,
    JSON.stringify({ lat: loc.lat, lng: loc.lng, name: loc.name })
  );
}

export function getPrayerTimes(lat: number, lng: number, date: Date): PrayerTimes {
  return new PrayerTimes(new Coordinates(lat, lng), date, CalculationMethod.Singapore());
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

const HIJRI_MONTHS = [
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

function getHijriOffset(): number {
  const val = Number(localStorage.getItem(HIJRI_OFFSET_KEY) ?? 0);
  return Number.isFinite(val) ? val : 0;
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
  return `${day} ${HIJRI_MONTHS[month - 1] ?? `Bulan ${month}`} ${year} H`;
}
