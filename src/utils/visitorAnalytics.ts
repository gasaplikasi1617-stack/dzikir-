import { formatShortCityName, getStoredLocation, subscribeLocationChange } from './prayerAndHijri';

const VISITOR_ID_KEY = 'dz_anon_vid_v1';
const SESSION_ID_KEY = 'dz_anon_sid_v1';
const LAST_HITS_SESSION_KEY = 'dz_recent_hits_v1';
const EXCLUDE_OWNER_LOCAL_KEY = 'dz_exclude_owner_hits_v1';
const EXCLUDED_SOURCE_SESSION_KEY = 'dz_excluded_source_v1';

const ROUTE_DEDUP_MS = 4_000;

function isExcludedHost(rawHost: string, includeLocalAndPreview: boolean): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host) return false;
  if (
    host === 'aistudio.google.com' ||
    host.endsWith('.aistudio.google.com') ||
    host === 'makersuite.google.com' ||
    host === 'vercel.com' ||
    host.endsWith('.vercel.com') ||
    host.endsWith('.run.app')
  ) {
    return true;
  }
  if (
    includeLocalAndPreview &&
    (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]')
  ) {
    return true;
  }
  return false;
}

export function isExcludedPreviewSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(EXCLUDED_SOURCE_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // ignore storage errors
  }

  let excluded = isExcludedHost(window.location.hostname || '', true);
  if (!excluded && typeof document !== 'undefined' && document.referrer) {
    try {
      const refHost = new URL(document.referrer).hostname;
      excluded = isExcludedHost(refHost, true);
    } catch {
      // ignore invalid referrer
    }
  }

  if (excluded) {
    try {
      sessionStorage.setItem(EXCLUDED_SOURCE_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }
  return excluded;
}

export type DeviceType = 'mobile' | 'tablet' | 'desktop';
export type OsFamily = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Linux' | 'Lainnya';
export type AppMode = 'pwa' | 'browser';

export interface VisitEventInput {
  visitorId: string;
  sessionId: string;
  path: string;
  pageLabel: string;
  dateKey: string;
  hour: number;
  deviceType: DeviceType;
  osFamily: OsFamily;
  appMode: AppMode;
  referrerHost: string;
  city: string;
  isNewVisitor: boolean;
}

function randomId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    }
  } catch {
    // ignore
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateVisitorId(): { visitorId: string; isNewVisitor: boolean } {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return { visitorId: existing, isNewVisitor: false };
    }
    const created = randomId('v');
    localStorage.setItem(VISITOR_ID_KEY, created);
    return { visitorId: created, isNewVisitor: true };
  } catch {
    return { visitorId: randomId('v'), isNewVisitor: false };
  }
}

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = randomId('s');
    sessionStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return randomId('s');
  }
}

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function detectDeviceType(): DeviceType {
  if (typeof navigator === 'undefined') return 'mobile';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(ua)) return 'tablet';
  if (/mobi|android|iphone|ipod/.test(ua)) return 'mobile';
  return 'desktop';
}

function detectOsFamily(): OsFamily {
  if (typeof navigator === 'undefined') return 'Lainnya';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Lainnya';
}

function detectAppMode(): AppMode {
  if (typeof window === 'undefined') return 'browser';
  const standaloneMedia = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return standaloneMedia || iosStandalone ? 'pwa' : 'browser';
}

export function getCommunityClientContext(): {
  visitorId: string;
  sessionId: string;
  deviceType: DeviceType;
  osFamily: OsFamily;
  appMode: AppMode;
} {
  const { visitorId } = getOrCreateVisitorId();
  return {
    visitorId,
    sessionId: getOrCreateSessionId(),
    deviceType: detectDeviceType(),
    osFamily: detectOsFamily(),
    appMode: detectAppMode(),
  };
}

function detectReferrerHost(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'direct';
  try {
    const refUrl = new URL(document.referrer);
    if (refUrl.host === window.location.host) return 'internal';
    return (refUrl.hostname || 'direct').slice(0, 80);
  } catch {
    return 'direct';
  }
}

function readSavedCityLabel(): string {
  try {
    const loc = getStoredLocation();
    if (loc.isFallback) return '';
    return formatShortCityName(loc).trim().slice(0, 64);
  } catch {
    return '';
  }
}

export function sanitizePath(rawPath: string): string {
  const cleaned = rawPath.split('?')[0].split('#')[0].replace(/[^a-zA-Z0-9_\-/]/g, '');
  if (!cleaned.startsWith('/')) return `/${cleaned}`.slice(0, 120);
  return (cleaned || '/').slice(0, 120);
}

export function resolvePageLabel(pathname: string): string {
  const clean = sanitizePath(pathname);
  if (clean === '/' || clean === '/tracker/dzikir' || clean === '/app/tracker/dzikir') {
    return 'Beranda Tracker';
  }
  if (clean === '/kalender') return 'Kalender Puasa';
  if (clean === '/dzikir') return 'Menu Utama';
  if (clean === '/dzikir/pagi') return 'Dzikir Pagi';
  if (clean === '/dzikir/petang') return 'Dzikir Petang';
  if (clean === '/dzikir/pagi/video') return 'Video Dzikir Pagi';
  if (clean === '/dzikir/petang/video') return 'Video Dzikir Petang';
  if (clean === '/alquran') return 'Daftar Al-Qur’an';
  if (clean.startsWith('/alquran/')) return 'Baca Al-Qur’an';
  if (clean === '/jadwal-sholat') return 'Jadwal Sholat';
  if (clean === '/kiblat') return 'Arah Kiblat';
  if (clean === '/masjid-terdekat') return 'Masjid Terdekat';
  if (clean === '/tasbih') return 'Tasbih Digital';
  return clean.slice(0, 64) || 'Halaman Lain';
}

export function getCachedExcludeOwnerVisits(): boolean {
  try {
    const val = localStorage.getItem(EXCLUDE_OWNER_LOCAL_KEY);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

export function setCachedExcludeOwnerVisits(exclude: boolean): void {
  try {
    localStorage.setItem(EXCLUDE_OWNER_LOCAL_KEY, exclude ? '1' : '0');
  } catch {
    // ignore
  }
}

function shouldDeduplicateHit(path: string): boolean {
  try {
    const raw = sessionStorage.getItem(LAST_HITS_SESSION_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const now = Date.now();
    const lastTs = map[path] ?? 0;
    if (now - lastTs < ROUTE_DEDUP_MS) {
      return true;
    }
    map[path] = now;
    const entries = Object.entries(map).filter(([, ts]) => now - ts < 600_000);
    sessionStorage.setItem(LAST_HITS_SESSION_KEY, JSON.stringify(Object.fromEntries(entries)));
    return false;
  } catch {
    return false;
  }
}

interface ActiveVisitTimer {
  visitId: string;
  sessionId: string;
  path: string;
  city: string;
  activeMs: number;
  visibleSinceMs: number;
  lastSentSec: number;
}

let activeVisit: ActiveVisitTimer | null = null;
let mediaPlaybackActive = false;

function isVisitCurrentlyActive(): boolean {
  if (mediaPlaybackActive) return true;
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

function computeActiveSeconds(visit: ActiveVisitTimer): number {
  const now = Date.now();
  const running =
    visit.visibleSinceMs > 0 ? Math.max(0, now - visit.visibleSinceMs) : 0;
  return Math.min(86400, Math.round((visit.activeMs + running) / 1000));
}

function sendDurationPayload(
  visitId: string,
  sessionId: string,
  durationSec: number,
  useBeacon = false
): void {
  const url = '/api/owner-analytics?action=duration';
  const body = JSON.stringify({ visitId, sessionId, durationSec });
  if (useBeacon) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) {
          return;
        }
      }
    } catch {
      // Fallback to fetch below
    }
  }
  try {
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
  } catch {
    // Silent telemetry
  }
}

function sendCityUpdatePayload(visitId: string, sessionId: string, city: string): void {
  if (!city) return;
  try {
    void fetch('/api/owner-analytics?action=city', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitId, sessionId, city }),
      keepalive: true,
    });
  } catch {
    // Silent telemetry
  }
}

function syncActiveVisitCityIfResolved(): void {
  if (!activeVisit) return;
  const resolved = readSavedCityLabel();
  if (!resolved || resolved === activeVisit.city) return;
  activeVisit.city = resolved;
  sendCityUpdatePayload(activeVisit.visitId, activeVisit.sessionId, resolved);
}

function resumeVisibleTimerIfNeeded(): void {
  if (!activeVisit) return;
  if (activeVisit.visibleSinceMs === 0 && isVisitCurrentlyActive()) {
    activeVisit.visibleSinceMs = Date.now();
  }
}

function flushActiveVisitDuration(minDeltaSec = 1, useBeacon = false): void {
  if (!activeVisit) return;
  resumeVisibleTimerIfNeeded();
  const sec = computeActiveSeconds(activeVisit);
  if (sec < 1 || sec - activeVisit.lastSentSec < minDeltaSec) return;
  activeVisit.lastSentSec = sec;
  sendDurationPayload(activeVisit.visitId, activeVisit.sessionId, sec, useBeacon);
}

export function setAnalyticsMediaActive(active: boolean): void {
  const prev = mediaPlaybackActive;
  mediaPlaybackActive = active;
  if (!activeVisit) return;
  const now = Date.now();

  if (active) {
    if (activeVisit.visibleSinceMs === 0) {
      activeVisit.visibleSinceMs = now;
    }
    if (!prev) {
      flushActiveVisitDuration(5, false);
    }
  } else {
    if (
      prev &&
      activeVisit.visibleSinceMs > 0 &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      activeVisit.activeMs += Math.max(0, now - activeVisit.visibleSinceMs);
      activeVisit.visibleSinceMs = 0;
      flushActiveVisitDuration(1, true);
    } else if (prev) {
      flushActiveVisitDuration(1, false);
    }
  }
}

export function pulseActiveVisit(deltaMs = 0): void {
  if (!activeVisit) return;
  if (deltaMs > 0 && activeVisit.visibleSinceMs === 0) {
    activeVisit.activeMs += Math.max(0, deltaMs);
  } else {
    resumeVisibleTimerIfNeeded();
  }
  flushActiveVisitDuration(5, false);
}

export function flushVisitDurationNow(): void {
  flushActiveVisitDuration(1, false);
}

export function setupVisitDurationListeners(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let lastInteractionResumeMs = 0;

  const onVisibilityChange = () => {
    if (!activeVisit) return;
    const now = Date.now();
    if (document.visibilityState === 'hidden') {
      if (mediaPlaybackActive) {
        // Layar redup/mati saat audio aktif: jangan hentikan timer, langsung sinkronkan durasi sementara
        resumeVisibleTimerIfNeeded();
        flushActiveVisitDuration(1, true);
      } else {
        if (activeVisit.visibleSinceMs > 0) {
          activeVisit.activeMs += Math.max(0, now - activeVisit.visibleSinceMs);
          activeVisit.visibleSinceMs = 0;
        }
        flushActiveVisitDuration(1, true);
      }
    } else if (document.visibilityState === 'visible') {
      if (activeVisit.visibleSinceMs === 0) {
        activeVisit.visibleSinceMs = now;
      }
      flushActiveVisitDuration(5, false);
    }
  };

  const onResumeSignal = () => {
    if (!activeVisit) return;
    const now = Date.now();
    if (now - lastInteractionResumeMs < 2000) return;
    lastInteractionResumeMs = now;
    if (isVisitCurrentlyActive() && activeVisit.visibleSinceMs === 0) {
      activeVisit.visibleSinceMs = now;
    }
  };

  const onPageHide = () => {
    if (!activeVisit) return;
    const now = Date.now();
    if (activeVisit.visibleSinceMs > 0) {
      activeVisit.activeMs += Math.max(0, now - activeVisit.visibleSinceMs);
      activeVisit.visibleSinceMs = 0;
    }
    flushActiveVisitDuration(1, true);
  };

  const heartbeatTimer = window.setInterval(() => {
    if (isVisitCurrentlyActive()) {
      resumeVisibleTimerIfNeeded();
      flushActiveVisitDuration(5, false);
    }
  }, 10_000);

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', onResumeSignal);
  window.addEventListener('pageshow', onResumeSignal);
  window.addEventListener('scroll', onResumeSignal, { passive: true });
  window.addEventListener('pointerdown', onResumeSignal, { passive: true });
  window.addEventListener('touchstart', onResumeSignal, { passive: true });
  window.addEventListener('pagehide', onPageHide);
  const unsubLocation = subscribeLocationChange(() => {
    syncActiveVisitCityIfResolved();
  });

  return () => {
    window.clearInterval(heartbeatTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', onResumeSignal);
    window.removeEventListener('pageshow', onResumeSignal);
    window.removeEventListener('scroll', onResumeSignal);
    window.removeEventListener('pointerdown', onResumeSignal);
    window.removeEventListener('touchstart', onResumeSignal);
    window.removeEventListener('pagehide', onPageHide);
    unsubLocation();
    flushActiveVisitDuration(1, true);
  };
}

/**
 * Records a silent background page visit to /api/owner-analytics?action=hit (write-only).
 * Never displays any public counter UI and skips owner routes / excluded owner sessions.
 */
export async function trackPageVisit(rawPathname: string, isOwnerSignedIn = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  // Flush duration of the previous page before starting the next page
  flushActiveVisitDuration(1, false);
  mediaPlaybackActive = false;

  const cleanPath = sanitizePath(rawPathname);
  if (cleanPath.startsWith('/owner') || cleanPath.startsWith('/analisa-pengunjung')) {
    activeVisit = null;
    return;
  }

  if (isExcludedPreviewSession()) {
    activeVisit = null;
    return;
  }

  if (isOwnerSignedIn && getCachedExcludeOwnerVisits()) {
    activeVisit = null;
    return;
  }

  if (shouldDeduplicateHit(cleanPath)) {
    return;
  }

  const now = new Date();
  const { visitorId, isNewVisitor } = getOrCreateVisitorId();
  const sessionId = getOrCreateSessionId();

  const payload: VisitEventInput = {
    visitorId,
    sessionId,
    path: cleanPath,
    pageLabel: resolvePageLabel(cleanPath),
    dateKey: getLocalDateKey(now),
    hour: now.getHours(),
    deviceType: detectDeviceType(),
    osFamily: detectOsFamily(),
    appMode: detectAppMode(),
    referrerHost: detectReferrerHost(),
    city: readSavedCityLabel(),
    isNewVisitor,
  };

  const sendHitAttempt = async (attemptPayload: VisitEventInput, allowRetry: boolean): Promise<void> => {
    try {
      const res = await fetch('/api/owner-analytics?action=hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attemptPayload),
        keepalive: true,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        id?: string;
        city?: string;
        skipped?: boolean;
      } | null;
      if (res.ok && json?.ok && typeof json.id === 'string') {
        const latestCity = readSavedCityLabel() || json.city || attemptPayload.city || '';
        activeVisit = {
          visitId: json.id,
          sessionId,
          path: cleanPath,
          city: latestCity,
          activeMs: 0,
          visibleSinceMs: isVisitCurrentlyActive() ? Date.now() : 0,
          lastSentSec: 0,
        };
        if (latestCity && latestCity !== (json.city ?? attemptPayload.city ?? '')) {
          sendCityUpdatePayload(json.id, sessionId, latestCity);
        }
        return;
      }
      if (allowRetry && res.status === 202 && json?.skipped) {
        window.setTimeout(() => {
          const refreshedCity = readSavedCityLabel() || attemptPayload.city;
          void sendHitAttempt({ ...attemptPayload, city: refreshedCity }, false);
        }, 1500);
      }
    } catch {
      if (allowRetry && typeof navigator !== 'undefined' && navigator.onLine !== false) {
        window.setTimeout(() => {
          const refreshedCity = readSavedCityLabel() || attemptPayload.city;
          void sendHitAttempt({ ...attemptPayload, city: refreshedCity }, false);
        }, 1500);
      }
    }
  };

  await sendHitAttempt(payload, true);
}
