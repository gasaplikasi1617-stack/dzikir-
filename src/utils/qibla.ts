import { Coordinates, Qibla } from 'adhan';

export const KAABA_LAT = 21.422487;
export const KAABA_LNG = 39.826206;

export function getQiblaBearing(lat: number, lng: number): number {
  const bearing = Qibla(new Coordinates(lat, lng));
  return ((bearing % 360) + 360) % 360;
}

export function getDistanceBetweenKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function getDistanceToKaabaKm(lat: number, lng: number): number {
  return Math.round(getDistanceBetweenKm(lat, lng, KAABA_LAT, KAABA_LNG));
}

export function formatDistanceMeters(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

const CARDINALS = [
  'Utara',
  'Timur Laut',
  'Timur',
  'Tenggara',
  'Selatan',
  'Barat Daya',
  'Barat',
  'Barat Laut',
];

export function getCardinalLabel(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return CARDINALS[idx];
}

export function getWestNorthReference(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  if (norm >= 270 && norm < 360) {
    return `${(norm - 270).toFixed(1)}° ke utara dari arah Barat`;
  }
  if (norm > 180 && norm < 270) {
    return `${(270 - norm).toFixed(1)}° ke selatan dari arah Barat`;
  }
  if (norm >= 0 && norm < 90) {
    return `${norm.toFixed(1)}° ke timur dari arah Utara`;
  }
  return `${Math.abs(90 - norm).toFixed(1)}° dari arah Timur`;
}

export function normalizeAngleDelta(targetDeg: number, currentDeg: number): number {
  let diff = ((targetDeg - currentDeg) % 360 + 540) % 360 - 180;
  if (diff === -180) diff = 180;
  return diff;
}

/**
 * Computes the next continuous angle closest to `prevContinuous` matching `targetMod360`
 * so CSS rotation never snaps 360° backwards when crossing 0°/360°.
 */
export function stepContinuousAngle(prevContinuous: number, targetMod360: number): number {
  const currentMod = ((prevContinuous % 360) + 360) % 360;
  const delta = normalizeAngleDelta(targetMod360, currentMod);
  return prevContinuous + delta;
}
