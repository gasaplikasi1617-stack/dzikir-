import {
  BookOpen,
  CheckCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MoonStar,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnalyticsErrorBoundary, useOwnerAuth } from '../components/OwnerAuthProvider';
import { PageShell } from '../components/PageShell';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  getCachedExcludeOwnerVisits,
  setCachedExcludeOwnerVisits,
  type AppMode,
  type DeviceType,
  type OsFamily,
} from '../utils/visitorAnalytics';

interface VisitEventRow {
  id: string;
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
  createdAtMs: number;
  durationSec?: number;
}

type RangeFilter = 'today' | '7d' | '30d' | 'all';

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateKeyOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getLocalDateKey(d);
}

function getEventDateKey(ev: { createdAtMs?: number; dateKey: string }): string {
  if (typeof ev.createdAtMs === 'number' && Number.isFinite(ev.createdAtMs) && ev.createdAtMs > 0) {
    return getLocalDateKey(new Date(ev.createdAtMs));
  }
  return ev.dateKey;
}

function getEventHour(ev: { createdAtMs?: number; hour: number }): number {
  if (typeof ev.createdAtMs === 'number' && Number.isFinite(ev.createdAtMs) && ev.createdAtMs > 0) {
    return new Date(ev.createdAtMs).getHours();
  }
  return ev.hour;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function formatClockTime(ms: number): string {
  if (!ms) return '--:--';
  const d = new Date(ms);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTimeFull(ms: number): string {
  if (!ms) return 'Baru saja';
  const d = new Date(ms);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return `${sec} dtk`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) {
    return remSec > 0 ? `${mins}m ${remSec}d` : `${mins} mnt`;
  }
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}j ${remMin}m` : `${hrs} jam`;
}

const OWNER_ARCHIVE_KEY = 'dz_owner_events_archive_v1';
const OWNER_PRACTICE_MARKERS_KEY = 'dz_owner_practice_markers_v1';
const OWNER_MISYKAT_DAILY_KEY = 'dz_owner_misykat_daily_v1';
const MAX_ARCHIVE_EVENTS = 5000;
const MIN_PRACTICE_READ_SEC = 120;

interface PracticeTodayPayload {
  dateKey: string;
  local: {
    pagiDone: number;
    petangDone: number;
    activePagi: number;
    activePetang: number;
    quranDone: number;
    quranActive: number;
    quranMaxSec: number;
  };
  misykat: {
    pagiDone: number;
    petangDone: number;
    activePagi: number;
    activePetang: number;
  };
}

type MisykatDailyMap = Record<string, { pagiDone: number; petangDone: number }>;

function readArchiveList(key: string): VisitEventRow[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is VisitEventRow => Boolean(item && typeof item.id === 'string'))
      : [];
  } catch {
    return [];
  }
}

function writeArchiveList(key: string, rows: VisitEventRow[], limit = MAX_ARCHIVE_EVENTS): void {
  try {
    localStorage.setItem(key, JSON.stringify(rows.slice(0, limit)));
  } catch {
    try {
      localStorage.setItem(key, JSON.stringify(rows.slice(0, Math.min(limit, 2000))));
    } catch {
      // ignore storage quota errors
    }
  }
}

function readMisykatDailyArchive(): MisykatDailyMap {
  try {
    const raw = localStorage.getItem(OWNER_MISYKAT_DAILY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MisykatDailyMap) : {};
  } catch {
    return {};
  }
}

function parseMisykatSnapshotLabel(label: string): { pagiDone: number; petangDone: number } | null {
  const m = /^Misykat\s+p=(\d+)\s+t=(\d+)$/i.exec(label.trim());
  if (!m) return null;
  return {
    pagiDone: Math.max(0, Number(m[1]) || 0),
    petangDone: Math.max(0, Number(m[2]) || 0),
  };
}

function saveMisykatDailyArchive(
  serverHistory?: MisykatDailyMap | null,
  markers?: VisitEventRow[],
  todayInfo?: PracticeTodayPayload | null
): MisykatDailyMap {
  const merged: MisykatDailyMap = { ...readMisykatDailyArchive() };
  const mergeEntry = (dk: string, pagi: number, petang: number) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return;
    const existing = merged[dk];
    const nextPagi = Math.max(existing?.pagiDone ?? 0, Number(pagi) || 0);
    const nextPetang = Math.max(existing?.petangDone ?? 0, Number(petang) || 0);
    if (nextPagi > 0 || nextPetang > 0 || existing) {
      merged[dk] = { pagiDone: nextPagi, petangDone: nextPetang };
    }
  };

  if (serverHistory && typeof serverHistory === 'object') {
    for (const [dk, val] of Object.entries(serverHistory)) {
      if (val && typeof val === 'object') {
        mergeEntry(dk, val.pagiDone ?? 0, val.petangDone ?? 0);
      }
    }
  }

  if (Array.isArray(markers)) {
    for (const ev of markers) {
      if (!ev || ev.path !== '/_dzikir/misykat-snapshot') continue;
      const dk = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey) ? ev.dateKey : getEventDateKey(ev);
      const parsed = parseMisykatSnapshotLabel(ev.pageLabel || '');
      if (parsed) {
        mergeEntry(dk, parsed.pagiDone, parsed.petangDone);
      }
    }
  }

  if (todayInfo && /^\d{4}-\d{2}-\d{2}$/.test(todayInfo.dateKey)) {
    mergeEntry(todayInfo.dateKey, todayInfo.misykat.pagiDone ?? 0, todayInfo.misykat.petangDone ?? 0);
  }

  const trimmedKeys = Object.keys(merged).sort().slice(-90);
  const next: MisykatDailyMap = Object.fromEntries(trimmedKeys.map((k) => [k, merged[k]]));
  try {
    localStorage.setItem(OWNER_MISYKAT_DAILY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function clearOwnerArchive(): void {
  try {
    localStorage.removeItem(OWNER_ARCHIVE_KEY);
    localStorage.removeItem(OWNER_PRACTICE_MARKERS_KEY);
    localStorage.removeItem(OWNER_MISYKAT_DAILY_KEY);
  } catch {
    // ignore
  }
}

function mergeEventsIntoArchiveKey(
  key: string,
  serverEvents: VisitEventRow[],
  limit = MAX_ARCHIVE_EVENTS
): VisitEventRow[] {
  const archived = readArchiveList(key);
  const byId = new Map<string, VisitEventRow>();
  for (const ev of archived) {
    byId.set(ev.id, ev);
  }
  for (const ev of serverEvents) {
    const prev = byId.get(ev.id);
    if (prev) {
      byId.set(ev.id, {
        ...prev,
        ...ev,
        city: (ev.city || '').trim() || (prev.city || '').trim(),
        durationSec: Math.max(
          0,
          Number(ev.durationSec ?? 0) || 0,
          Number(prev.durationSec ?? 0) || 0
        ),
      });
    } else {
      byId.set(ev.id, ev);
    }
  }
  const merged = Array.from(byId.values())
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
    .slice(0, limit);
  writeArchiveList(key, merged, limit);
  return merged;
}

function mergeEventsWithArchive(serverEvents: VisitEventRow[]): VisitEventRow[] {
  return mergeEventsIntoArchiveKey(OWNER_ARCHIVE_KEY, serverEvents, MAX_ARCHIVE_EVENTS);
}

function getDateKeyShift(baseDateKey: string, deltaDays: number): string {
  const [y, m, d] = baseDateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

function formatDayMonthShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
}

function OwnerAnalyticsInner() {
  const {
    token,
    isAuthReady,
    statusKnown,
    isOwner,
    configured,
    usingEnvPasscode,
    storageMode,
    configError,
    envDiagnostics,
    authLoading,
    authError,
    setupOwnerPassword,
    loginWithPassword,
    changeOwnerPassword,
    logoutOwner,
    refreshStatus,
  } = useOwnerAuth();

  // First-run setup / Login form state
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localFormError, setLocalFormError] = useState<string | null>(null);

  // Dashboard state
  const [totalServerHits, setTotalServerHits] = useState<number>(0);
  const [events, setEvents] = useState<VisitEventRow[]>([]);
  const [practiceMarkers, setPracticeMarkers] = useState<VisitEventRow[]>(() =>
    readArchiveList(OWNER_PRACTICE_MARKERS_KEY)
  );
  const [practiceToday, setPracticeToday] = useState<PracticeTodayPayload | null>(null);
  const [misykatDailyMap, setMisykatDailyMap] = useState<MisykatDailyMap>(() =>
    readMisykatDailyArchive()
  );
  const [recapPeriod, setRecapPeriod] = useState<'daily' | 'weekly'>('daily');
  const [loadingData, setLoadingData] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [range, setRange] = useState<RangeFilter>('7d');
  const [excludeOwnerVisits, setExcludeOwnerVisits] = useState<boolean>(() =>
    getCachedExcludeOwnerVisits()
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);

  // Optional Change Password panel
  const [showChangePw, setShowChangePw] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');

  const [nowDayStamp, setNowDayStamp] = useState<string>(() => getLocalDateKey(new Date()));

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoadingData(true);
      setFetchError(null);
      try {
        const res = await fetch(`/api/owner-analytics?action=dashboard&_t=${Date.now()}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          logoutOwner();
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          totalHits?: number;
          events?: VisitEventRow[];
          practiceMarkers?: VisitEventRow[];
          misykatHistory?: MisykatDailyMap;
          practiceToday?: PracticeTodayPayload;
          excludeOwnerVisits?: boolean;
        };
        const incomingEvents = Array.isArray(data.events) ? data.events : [];
        const mergedEvents = mergeEventsWithArchive(incomingEvents);
        const incomingMarkers = Array.isArray(data.practiceMarkers) ? data.practiceMarkers : [];
        const mergedMarkers = mergeEventsIntoArchiveKey(
          OWNER_PRACTICE_MARKERS_KEY,
          incomingMarkers,
          3000
        );
        const serverTotal = typeof data.totalHits === 'number' ? data.totalHits : 0;
        setTotalServerHits(Math.max(serverTotal, mergedEvents.length));
        setEvents(mergedEvents);
        setPracticeMarkers(mergedMarkers);
        if (data.practiceToday) {
          setPracticeToday(data.practiceToday);
        }
        setMisykatDailyMap(
          saveMisykatDailyArchive(data.misykatHistory, mergedMarkers, data.practiceToday ?? null)
        );
        setNowDayStamp(getLocalDateKey(new Date()));
        if (typeof data.excludeOwnerVisits === 'boolean') {
          setExcludeOwnerVisits(data.excludeOwnerVisits);
          setCachedExcludeOwnerVisits(data.excludeOwnerVisits);
        }
      } catch {
        setFetchError('Gagal mengambil data analisa dari server.');
      } finally {
        if (!silent) setLoadingData(false);
      }
    },
    [token, logoutOwner]
  );

  useEffect(() => {
    if (!isAuthReady || !isOwner || !token) {
      setEvents([]);
      setPracticeMarkers([]);
      setPracticeToday(null);
      setTotalServerHits(0);
      return;
    }
    void loadDashboard(false);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDashboard(true);
      }
    }, 5_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadDashboard(true);
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAuthReady, isOwner, token, loadDashboard]);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalFormError(null);
    if (passwordInput.length < 6) {
      setLocalFormError('Password minimal 6 karakter.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setLocalFormError('Konfirmasi password tidak cocok.');
      return;
    }
    const ok = await setupOwnerPassword(passwordInput);
    if (ok) {
      setPasswordInput('');
      setConfirmPasswordInput('');
      showToast('Password Owner Tersimpan', 'Akses analisa Owner siap digunakan.', 2400);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalFormError(null);
    if (!passwordInput) {
      setLocalFormError('Masukkan password Owner.');
      return;
    }
    const ok = await loginWithPassword(passwordInput);
    if (ok) {
      setPasswordInput('');
    }
  };

  const handleChangePwSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalFormError(null);
    if (newPw.length < 6) {
      setLocalFormError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPw !== confirmNewPw) {
      setLocalFormError('Konfirmasi password baru tidak sama.');
      return;
    }
    const ok = await changeOwnerPassword(curPw, newPw);
    if (ok) {
      setCurPw('');
      setNewPw('');
      setConfirmNewPw('');
      setShowChangePw(false);
      showToast('Password Diperbarui', 'Password Owner berhasil diganti.', 2400);
    }
  };

  const todayKey = nowDayStamp;
  const yesterdayKey = useMemo(() => {
    void nowDayStamp;
    return getDateKeyOffset(1);
  }, [nowDayStamp]);
  const start7dKey = useMemo(() => {
    void nowDayStamp;
    return getDateKeyOffset(6);
  }, [nowDayStamp]);
  const start30dKey = useMemo(() => {
    void nowDayStamp;
    return getDateKeyOffset(29);
  }, [nowDayStamp]);

  const filteredEvents = useMemo(() => {
    if (range === 'today') return events.filter((e) => getEventDateKey(e) === todayKey);
    if (range === '7d') return events.filter((e) => getEventDateKey(e) >= start7dKey);
    if (range === '30d') return events.filter((e) => getEventDateKey(e) >= start30dKey);
    return events;
  }, [events, range, todayKey, start7dKey, start30dKey]);

  const analytics = useMemo(() => {
    const todayHits = events.filter((e) => getEventDateKey(e) === todayKey);
    const yesterdayHits = events.filter((e) => getEventDateKey(e) === yesterdayKey);
    const todayUnique = new Set(todayHits.map((e) => e.visitorId)).size;

    const uniqueVisitors = new Set(filteredEvents.map((e) => e.visitorId)).size;
    const uniqueSessions = new Set(filteredEvents.map((e) => e.sessionId)).size;
    const newVisitors = filteredEvents.filter((e) => e.isNewVisitor).length;
    const pwaHits = filteredEvents.filter((e) => e.appMode === 'pwa').length;
    const pwaPct = filteredEvents.length
      ? Math.round((pwaHits / filteredEvents.length) * 100)
      : 0;

    const spanDays = range === '30d' ? 14 : 7;
    const dailySeries: Array<{ dateKey: string; label: string; hits: number; unique: number }> = [];
    for (let i = spanDays - 1; i >= 0; i--) {
      const dk = getDateKeyOffset(i);
      const dayRows = events.filter((e) => getEventDateKey(e) === dk);
      dailySeries.push({
        dateKey: dk,
        label: formatShortDate(dk),
        hits: dayRows.length,
        unique: new Set(dayRows.map((r) => r.visitorId)).size,
      });
    }
    const maxDailyHits = Math.max(1, ...dailySeries.map((d) => d.hits));

    const hourBuckets = Array.from({ length: 24 }, (_, hr) => ({ hour: hr, hits: 0 }));
    for (const ev of filteredEvents) {
      const hr = getEventHour(ev);
      if (hr >= 0 && hr <= 23) hourBuckets[hr].hits += 1;
    }
    const maxHourHits = Math.max(1, ...hourBuckets.map((h) => h.hits));
    const peakHour = hourBuckets.reduce(
      (best, cur) => (cur.hits > best.hits ? cur : best),
      hourBuckets[0]
    );

    const pageMap = new Map<
      string,
      { label: string; path: string; hits: number; visitors: Set<string>; totalSec: number }
    >();
    for (const ev of filteredEvents) {
      const key = ev.pageLabel || ev.path;
      const dur = Math.max(0, Math.round(Number(ev.durationSec ?? 0)) || 0);
      const cur = pageMap.get(key);
      if (cur) {
        cur.hits += 1;
        cur.visitors.add(ev.visitorId);
        cur.totalSec += dur;
      } else {
        pageMap.set(key, {
          label: key,
          path: ev.path,
          hits: 1,
          visitors: new Set([ev.visitorId]),
          totalSec: dur,
        });
      }
    }
    const topPages = Array.from(pageMap.values())
      .map((p) => ({
        label: p.label,
        path: p.path,
        hits: p.hits,
        uniqueVisitors: p.visitors.size,
        totalSec: p.totalSec,
      }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 8);

    // Per-session duration: combine active visible tracking (durationSec) with multi-hit timestamp span
    const sessionAgg = new Map<
      string,
      { sumDurSec: number; minTs: number; maxTs: number }
    >();
    for (const ev of filteredEvents) {
      const dur = Math.max(0, Math.round(Number(ev.durationSec ?? 0)) || 0);
      const ts = Number(ev.createdAtMs || 0);
      const cur = sessionAgg.get(ev.sessionId);
      if (cur) {
        cur.sumDurSec += dur;
        if (ts > 0) {
          cur.minTs = cur.minTs > 0 ? Math.min(cur.minTs, ts) : ts;
          cur.maxTs = Math.max(cur.maxTs, ts);
        }
      } else {
        sessionAgg.set(ev.sessionId, { sumDurSec: dur, minTs: ts, maxTs: ts });
      }
    }
    let totalDurationSec = 0;
    let maxDurationSec = 0;
    let quickSessions = 0;
    let mediumSessions = 0;
    let deepSessions = 0;
    for (const s of sessionAgg.values()) {
      const spanSec = s.minTs > 0 && s.maxTs > s.minTs ? Math.round((s.maxTs - s.minTs) / 1000) : 0;
      const dur = Math.max(s.sumDurSec, spanSec);
      totalDurationSec += dur;
      if (dur > maxDurationSec) maxDurationSec = dur;
      if (dur < 30) quickSessions += 1;
      else if (dur <= 120) mediumSessions += 1;
      else deepSessions += 1;
    }
    const avgDurationSec = uniqueSessions > 0 ? Math.round(totalDurationSec / uniqueSessions) : 0;

    const osMap = new Map<string, number>();
    for (const ev of filteredEvents) {
      osMap.set(ev.osFamily, (osMap.get(ev.osFamily) ?? 0) + 1);
    }
    const osList = Array.from(osMap.entries())
      .map(([name, hits]) => ({ name, hits }))
      .sort((a, b) => b.hits - a.hits);

    const cityMap = new Map<string, { hits: number; visitors: Set<string> }>();
    for (const ev of filteredEvents) {
      const c = ev.city.trim() || 'Tidak diketahui';
      const cur = cityMap.get(c);
      if (cur) {
        cur.hits += 1;
        cur.visitors.add(ev.visitorId);
      } else {
        cityMap.set(c, { hits: 1, visitors: new Set([ev.visitorId]) });
      }
    }
    const allCities = Array.from(cityMap.entries())
      .map(([name, info]) => ({
        name,
        hits: info.hits,
        uniqueVisitors: info.visitors.size,
      }))
      .sort((a, b) => b.hits - a.hits || b.uniqueVisitors - a.uniqueVisitors);

    const refMap = new Map<string, number>();
    for (const ev of filteredEvents) {
      const r =
        ev.referrerHost === 'direct' || ev.referrerHost === 'internal'
          ? 'Langsung / PWA'
          : ev.referrerHost;
      refMap.set(r, (refMap.get(r) ?? 0) + 1);
    }
    const topReferrers = Array.from(refMap.entries())
      .map(([name, hits]) => ({ name, hits }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 6);

    return {
      todayHits: todayHits.length,
      yesterdayHits: yesterdayHits.length,
      todayUnique,
      uniqueVisitors,
      uniqueSessions,
      newVisitors,
      pwaHits,
      pwaPct,
      totalDurationSec,
      avgDurationSec,
      maxDurationSec,
      quickSessions,
      mediumSessions,
      deepSessions,
      dailySeries,
      maxDailyHits,
      hourBuckets,
      maxHourHits,
      peakHour,
      topPages,
      osList,
      allCities,
      topReferrers,
    };
  }, [events, filteredEvents, range, todayKey, yesterdayKey]);

  const practiceRecap = useMemo(() => {
    type DayAccumulator = {
      quranDoneVisitors: Set<string>;
      pagiDoneVisitors: Set<string>;
      petangDoneVisitors: Set<string>;
      quranSecByVisitor: Map<string, number>;
      pagiSecByVisitor: Map<string, number>;
      petangSecByVisitor: Map<string, number>;
    };

    const byDate = new Map<string, DayAccumulator>();
    const ensureDay = (dk: string): DayAccumulator => {
      let row = byDate.get(dk);
      if (!row) {
        row = {
          quranDoneVisitors: new Set(),
          pagiDoneVisitors: new Set(),
          petangDoneVisitors: new Set(),
          quranSecByVisitor: new Map(),
          pagiSecByVisitor: new Map(),
          petangSecByVisitor: new Map(),
        };
        byDate.set(dk, row);
      }
      return row;
    };

    const allPracticeSource = [...events, ...practiceMarkers];
    for (const ev of allPracticeSource) {
      if (!ev?.visitorId) continue;
      const dk = /^\d{4}-\d{2}-\d{2}$/.test(ev.dateKey) ? ev.dateKey : getEventDateKey(ev);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) continue;
      const acc = ensureDay(dk);
      const dur = Math.max(0, Math.round(Number(ev.durationSec ?? 0)) || 0);
      if (ev.path === '/_dzikir/pagi-done') {
        acc.pagiDoneVisitors.add(ev.visitorId);
      } else if (ev.path === '/_dzikir/petang-done') {
        acc.petangDoneVisitors.add(ev.visitorId);
      } else if (ev.path === '/_dzikir/quran-done') {
        acc.quranDoneVisitors.add(ev.visitorId);
      } else if (ev.path === '/dzikir/pagi' || ev.path === '/dzikir/pagi/video') {
        acc.pagiSecByVisitor.set(ev.visitorId, (acc.pagiSecByVisitor.get(ev.visitorId) ?? 0) + dur);
      } else if (ev.path === '/dzikir/petang' || ev.path === '/dzikir/petang/video') {
        acc.petangSecByVisitor.set(ev.visitorId, (acc.petangSecByVisitor.get(ev.visitorId) ?? 0) + dur);
      } else if (ev.path.startsWith('/alquran/') && ev.path.length > '/alquran/'.length) {
        acc.quranSecByVisitor.set(ev.visitorId, (acc.quranSecByVisitor.get(ev.visitorId) ?? 0) + dur);
      }
    }

    const computeDaySummary = (dk: string) => {
      const acc = byDate.get(dk);
      const quranVisitors = new Set<string>(acc?.quranDoneVisitors ?? []);
      let quranMaxSec = 0;
      if (acc) {
        for (const [vid, sec] of acc.quranSecByVisitor.entries()) {
          if (sec > quranMaxSec) quranMaxSec = sec;
          if (sec >= MIN_PRACTICE_READ_SEC) quranVisitors.add(vid);
        }
        if (acc.quranDoneVisitors.size > 0 && quranMaxSec < MIN_PRACTICE_READ_SEC) {
          quranMaxSec = MIN_PRACTICE_READ_SEC;
        }
      }

      const pagiVisitors = new Set<string>(acc?.pagiDoneVisitors ?? []);
      if (acc) {
        for (const [vid, sec] of acc.pagiSecByVisitor.entries()) {
          if (sec >= MIN_PRACTICE_READ_SEC) pagiVisitors.add(vid);
        }
      }

      const petangVisitors = new Set<string>(acc?.petangDoneVisitors ?? []);
      if (acc) {
        for (const [vid, sec] of acc.petangSecByVisitor.entries()) {
          if (sec >= MIN_PRACTICE_READ_SEC) petangVisitors.add(vid);
        }
      }

      let serverQuran = quranVisitors.size;
      let serverPagi = pagiVisitors.size;
      let serverPetang = petangVisitors.size;
      if (practiceToday && practiceToday.dateKey === dk) {
        serverQuran = practiceToday.local.quranDone;
        serverPagi = practiceToday.local.pagiDone;
        serverPetang = practiceToday.local.petangDone;
        quranMaxSec = Math.max(quranMaxSec, practiceToday.local.quranMaxSec);
      }

      const archivedMisykat = misykatDailyMap[dk];
      const misykatPagi =
        practiceToday && practiceToday.dateKey === dk
          ? Math.max(practiceToday.misykat.pagiDone ?? 0, archivedMisykat?.pagiDone ?? 0)
          : (archivedMisykat?.pagiDone ?? 0);
      const misykatPetang =
        practiceToday && practiceToday.dateKey === dk
          ? Math.max(practiceToday.misykat.petangDone ?? 0, archivedMisykat?.petangDone ?? 0)
          : (archivedMisykat?.petangDone ?? 0);

      return {
        dateKey: dk,
        quranVisitors,
        pagiVisitors,
        petangVisitors,
        serverQuran,
        serverPagi,
        serverPetang,
        misykatPagi,
        misykatPetang,
        totalPagi: serverPagi + misykatPagi,
        totalPetang: serverPetang + misykatPetang,
        quranMaxSec,
      };
    };

    const dailySpan = range === '30d' || range === 'all' ? 14 : 7;
    const dailyRows = Array.from({ length: dailySpan }, (_, idx) => {
      const dk = getDateKeyOffset(idx);
      const s = computeDaySummary(dk);
      const label =
        idx === 0 ? 'Hari Ini' : idx === 1 ? 'Kemarin' : formatShortDate(dk);
      return { ...s, label };
    });

    // Weekly breakdown (Monday - Sunday) for last 4 weeks
    const [ty, tm, td] = todayKey.split('-').map(Number);
    const todayDate = new Date(ty, (tm || 1) - 1, td || 1);
    const dayOfWeekMon0 = (todayDate.getDay() + 6) % 7;
    const currentWeekStart = getDateKeyShift(todayKey, -dayOfWeekMon0);

    const weeklyRows = Array.from({ length: 4 }, (_, wIdx) => {
      const startKey = getDateKeyShift(currentWeekStart, -wIdx * 7);
      const endKey = getDateKeyShift(startKey, 6);
      const quranUniqueSet = new Set<string>();
      const pagiUniqueSet = new Set<string>();
      const petangUniqueSet = new Set<string>();
      let quranDays = 0;
      let pagiServerDays = 0;
      let petangServerDays = 0;
      let pagiMisykatDays = 0;
      let petangMisykatDays = 0;
      let quranMaxSec = 0;

      for (let d = 0; d < 7; d++) {
        const dk = getDateKeyShift(startKey, d);
        if (dk > todayKey) continue;
        const s = computeDaySummary(dk);
        for (const vid of s.quranVisitors) quranUniqueSet.add(vid);
        for (const vid of s.pagiVisitors) pagiUniqueSet.add(vid);
        for (const vid of s.petangVisitors) petangUniqueSet.add(vid);
        quranDays += s.serverQuran;
        pagiServerDays += s.serverPagi;
        petangServerDays += s.serverPetang;
        pagiMisykatDays += s.misykatPagi;
        petangMisykatDays += s.misykatPetang;
        if (s.quranMaxSec > quranMaxSec) quranMaxSec = s.quranMaxSec;
      }

      const label =
        wIdx === 0 ? 'Minggu Ini' : wIdx === 1 ? 'Minggu Lalu' : `${wIdx} Minggu Lalu`;
      const rangeLabel = `${formatDayMonthShort(startKey)} – ${formatDayMonthShort(endKey)}`;

      return {
        startKey,
        endKey,
        label,
        rangeLabel,
        quranUnique: Math.max(quranUniqueSet.size, wIdx === 0 && quranDays > 0 ? 1 : 0),
        quranDays,
        quranMaxSec,
        pagiServerUnique: Math.max(pagiUniqueSet.size, wIdx === 0 && pagiServerDays > 0 ? 1 : 0),
        pagiServerDays,
        pagiMisykatDays,
        pagiTotalDays: pagiServerDays + pagiMisykatDays,
        petangServerUnique: Math.max(
          petangUniqueSet.size,
          wIdx === 0 && petangServerDays > 0 ? 1 : 0
        ),
        petangServerDays,
        petangMisykatDays,
        petangTotalDays: petangServerDays + petangMisykatDays,
      };
    });

    const todayRow = computeDaySummary(todayKey);
    const liveLocal = practiceToday?.local ?? {
      pagiDone: todayRow.serverPagi,
      petangDone: todayRow.serverPetang,
      activePagi: 0,
      activePetang: 0,
      quranDone: todayRow.serverQuran,
      quranActive: 0,
      quranMaxSec: todayRow.quranMaxSec,
    };
    const liveMisykat = {
      pagiDone: Math.max(practiceToday?.misykat.pagiDone ?? 0, todayRow.misykatPagi),
      petangDone: Math.max(practiceToday?.misykat.petangDone ?? 0, todayRow.misykatPetang),
      activePagi: practiceToday?.misykat.activePagi ?? 0,
      activePetang: practiceToday?.misykat.activePetang ?? 0,
    };

    return {
      liveLocal,
      liveMisykat,
      dailyRows,
      weeklyRows,
    };
  }, [events, practiceMarkers, practiceToday, misykatDailyMap, range, todayKey]);

  const toggleExcludeOwner = async () => {
    if (!token || savingSettings) return;
    const nextVal = !excludeOwnerVisits;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/owner-analytics?action=settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ excludeOwnerVisits: nextVal }),
      });
      if (!res.ok) throw new Error('Failed');
      setExcludeOwnerVisits(nextVal);
      setCachedExcludeOwnerVisits(nextVal);
      showToast(
        'Pengaturan Disimpan',
        nextVal
          ? 'Kunjungan Owner tidak dihitung ke dalam hide counter.'
          : 'Semua kunjungan Owner ikut dihitung.',
        2200
      );
    } catch {
      showToast('Gagal Menyimpan', 'Periksa koneksi internet Anda.', 2200);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredEvents.length === 0) return;
    const headers = [
      'Waktu',
      'Tanggal',
      'Halaman',
      'Path',
      'Mode',
      'OS',
      'Perangkat',
      'Kota',
      'Sumber',
      'Durasi (detik)',
      'Pengunjung Baru',
      'ID Pengunjung',
    ];
    const escapeCsv = (val: string | number | boolean) =>
      `"${String(val).replace(/"/g, '""')}"`;
    const rows = filteredEvents.map((e) =>
      [
        formatDateTimeFull(e.createdAtMs),
        getEventDateKey(e),
        e.pageLabel,
        e.path,
        e.appMode === 'pwa' ? 'PWA Android/App' : 'Browser',
        e.osFamily,
        e.deviceType,
        e.city || '-',
        e.referrerHost,
        Math.max(0, Math.round(Number(e.durationSec ?? 0)) || 0),
        e.isNewVisitor ? 'Ya' : 'Tidak',
        e.visitorId,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analisa-pengunjung-${todayKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV Diunduh', `${filteredEvents.length} data kunjungan diekspor.`, 2200);
  };

  const handlePurge = async (resetTotal: boolean) => {
    if (!token || purging) return;
    setPurging(true);
    try {
      const res = await fetch('/api/owner-analytics?action=purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ resetTotal }),
      });
      if (!res.ok) throw new Error('Failed');
      clearOwnerArchive();
      setConfirmPurge(false);
      await loadDashboard();
      showToast(
        'Data Dibersihkan',
        resetTotal ? 'Log dan total counter direset ke 0.' : 'Riwayat log kunjungan dibersihkan.',
        2400
      );
    } catch {
      showToast('Gagal Membersihkan', 'Terjadi kendala saat menghapus data.', 2200);
    } finally {
      setPurging(false);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ backgroundColor: `${NAVY}14`, color: NAVY }}
        >
          <Loader2 size={26} strokeWidth={1.75} className="animate-spin" />
        </div>
        <p className="mt-3 text-sm font-extrabold" style={{ color: NAVY }}>
          Memeriksa Status Owner...
        </p>
      </div>
    );
  }

  // Gate 1: Not logged in (show Setup ONLY when server definitively reports configured=false without error)
  if (!isOwner) {
    const isSetupMode = statusKnown && !configured && !configError;
    const isLoginMode = !isSetupMode;
    const shownError = localFormError || authError || configError;

    return (
      <div className="flex flex-1 flex-col items-center justify-center p-5">
        <div className="w-full rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-center">
            <div
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{ backgroundColor: NAVY, color: GOLD }}
            >
              {isLoginMode ? (
                <Lock size={28} strokeWidth={1.75} />
              ) : (
                <ShieldCheck size={28} strokeWidth={1.75} />
              )}
            </div>
            <h2 className="mt-4 text-lg font-black tracking-tight" style={{ color: NAVY }}>
              {isLoginMode ? 'Masuk Khusus Owner' : 'Buat Password Owner'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              {isLoginMode
                ? 'Hide counter berjalan tersembunyi di latar belakang. Masukkan password Owner untuk melihat statistik pengunjung.'
                : 'Belum ada password Owner. Buat password sekali di sini agar hanya Anda yang bisa membuka hide counter dan analisa pengunjung.'}
            </p>
          </div>

          {shownError && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              <p>{shownError}</p>
              {(!statusKnown || configError) && (
                <button
                  type="button"
                  onClick={() => void refreshStatus()}
                  className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700"
                >
                  <RefreshCw size={12} strokeWidth={1.75} />
                  Muat Ulang Status
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={isLoginMode ? handleLoginSubmit : handleSetupSubmit}
            className="mt-4 space-y-3"
          >
            <div>
              <label className="mb-1 block text-xs font-bold text-gray-700">
                {isLoginMode ? 'Password Owner' : 'Password Baru (min. 6 karakter)'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Masukkan password Owner..."
                  autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                  className="h-12 w-full rounded-xl border border-gray-300 bg-gray-50 pl-3.5 pr-11 text-sm font-semibold text-gray-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-gray-500"
                >
                  {showPassword ? (
                    <EyeOff size={18} strokeWidth={1.75} />
                  ) : (
                    <Eye size={18} strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            {!isLoginMode && (
              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">
                  Ulangi Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Ketik ulang password..."
                  autoComplete="new-password"
                  className="h-12 w-full rounded-xl border border-gray-300 bg-gray-50 px-3.5 text-sm font-semibold text-gray-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
              style={{ backgroundColor: NAVY }}
            >
              {isLoginMode ? (
                <LogIn size={18} strokeWidth={1.75} style={{ color: GOLD }} />
              ) : (
                <CheckCheck size={18} strokeWidth={1.75} style={{ color: GOLD }} />
              )}
              <span className="whitespace-nowrap">
                {authLoading
                  ? 'Memproses...'
                  : isLoginMode
                    ? 'Buka Analisa Pengunjung'
                    : 'Simpan Password & Masuk'}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const hitDiff = analytics.todayHits - analytics.yesterdayHits;

  return (
    <div className="space-y-4 p-4 pb-12">
      {/* 1. Hero Focal Card: Hide Counter Total */}
      <div
        className="rounded-2xl p-5 text-white shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #0F233D 0%, #1E3A5F 62%, #059669 100%)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-white/80">
              Hide Counter · Khusus Owner
            </p>
            <p className="mt-1 text-4xl font-black tracking-tight tabular-nums">
              {totalServerHits.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs font-medium text-white/85">
              Total kunjungan tercatat <span aria-hidden="true">·</span>{' '}
              <span className="font-bold" style={{ color: GOLD }}>
                Tersembunyi dari publik
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Muat ulang data analisa"
            onClick={() => void loadDashboard()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white active:scale-95"
          >
            <RefreshCw size={19} strokeWidth={1.75} className={loadingData ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/20 pt-3 text-[11px] font-semibold text-white/90 tabular-nums">
          <span>Hari ini: {analytics.todayHits.toLocaleString('id-ID')}</span>
          <span aria-hidden="true">·</span>
          <span>Unik hari ini: {analytics.todayUnique.toLocaleString('id-ID')}</span>
          <span aria-hidden="true">·</span>
          <span>
            Storage:{' '}
            {storageMode === 'apps-script'
              ? 'Google Sheets Permanen'
              : storageMode === 'redis'
                ? 'Redis KV Permanen'
                : storageMode === 'vercel-tmp'
                  ? 'Serverless Sementara'
                  : 'Disk Lokal'}
          </span>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
          {fetchError}
        </div>
      )}

      {storageMode === 'vercel-tmp' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
          <b>Info Penyimpanan Vercel:</b>{' '}
          {envDiagnostics?.hasGasUrl && !envDiagnostics?.gasUrlValid ? (
            <>
              Format <code>GAS_WEBAPP_URL</code> tidak valid (harus URL{' '}
              <code>https://script.google.com/macros/s/.../exec</code> tanpa tanda kutip), lalu klik{' '}
              <b>Redeploy</b>.
            </>
          ) : (
            <>
              Vercel belum mendeteksi <code>GAS_WEBAPP_URL</code> pada deployment ini. Tambahkan URL
              Web App Google Apps Script di <b>Vercel → Settings → Environment Variables</b>{' '}
              (centang Production), lalu klik <b>Deployments → Redeploy</b>.
            </>
          )}
        </div>
      )}

      {/* 2. Filter Rentang Waktu */}
      <div
        className="grid grid-cols-4 gap-1 rounded-xl bg-gray-200/80 p-1"
        role="tablist"
        aria-label="Filter rentang waktu analisa"
      >
        {[
          { id: 'today' as RangeFilter, label: 'Hari Ini' },
          { id: '7d' as RangeFilter, label: '7 Hari' },
          { id: '30d' as RangeFilter, label: '30 Hari' },
          { id: 'all' as RangeFilter, label: 'Semua' },
        ].map((item) => {
          const active = range === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRange(item.id)}
              className="min-h-[40px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors"
              style={
                active ? { backgroundColor: NAVY, color: '#FFFFFF' } : { color: '#4B5563' }
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 3. 2x2 Key Metrics */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Kunjungan Periode</p>
          <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: NAVY }}>
            {filteredEvents.length.toLocaleString('id-ID')}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
            Kemarin: {analytics.yesterdayHits}{' '}
            {hitDiff !== 0 && (
              <span style={{ color: hitDiff > 0 ? '#059669' : '#DC2626' }}>
                ({hitDiff > 0 ? `+${hitDiff}` : hitDiff})
              </span>
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Pengunjung Unik</p>
          <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: '#059669' }}>
            {analytics.uniqueVisitors.toLocaleString('id-ID')}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
            Baru: {analytics.newVisitors.toLocaleString('id-ID')} perangkat
          </p>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Total Sesi</p>
          <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: NAVY }}>
            {analytics.uniqueSessions.toLocaleString('id-ID')}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
            Jam puncak:{' '}
            {analytics.peakHour.hits > 0
              ? `${String(analytics.peakHour.hour).padStart(2, '0')}:00`
              : '-'}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-semibold text-gray-500">Mode PWA / App</p>
          <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: '#D97706' }}>
            {analytics.pwaPct}%
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-gray-500 tabular-nums">
            {analytics.pwaHits.toLocaleString('id-ID')} dari {filteredEvents.length} hit
          </p>
        </div>
      </div>

      {/* 3b. Durasi Pengunjung */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-extrabold" style={{ color: NAVY }}>
            Durasi Pengunjung
          </p>
          <span className="text-[11px] font-semibold text-gray-500">
            Waktu baca aktif
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-gray-50 p-2.5 text-center">
            <p className="text-[10px] font-semibold text-gray-500">Rata-rata / Sesi</p>
            <p className="mt-0.5 text-base font-black tabular-nums" style={{ color: NAVY }}>
              {formatDuration(analytics.avgDurationSec)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-2.5 text-center">
            <p className="text-[10px] font-semibold text-gray-500">Total Durasi</p>
            <p className="mt-0.5 text-base font-black tabular-nums" style={{ color: '#059669' }}>
              {formatDuration(analytics.totalDurationSec)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-2.5 text-center">
            <p className="text-[10px] font-semibold text-gray-500">Terlama</p>
            <p className="mt-0.5 text-base font-black tabular-nums" style={{ color: '#D97706' }}>
              {formatDuration(analytics.maxDurationSec)}
            </p>
          </div>
        </div>

        {analytics.uniqueSessions > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-2.5 text-[11px]">
            <div className="flex items-center justify-between rounded-lg bg-gray-50 px-2 py-1">
              <span className="text-gray-500">&lt; 30 dtk</span>
              <span className="font-bold tabular-nums text-gray-800">
                {analytics.quickSessions}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-gray-50 px-2 py-1">
              <span className="text-gray-500">30d–2m</span>
              <span className="font-bold tabular-nums text-gray-800">
                {analytics.mediumSessions}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-gray-50 px-2 py-1">
              <span className="text-gray-500">&gt; 2 mnt</span>
              <span className="font-bold tabular-nums text-emerald-700">
                {analytics.deepSessions}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3c. Rekapitulasi Pengguna Ibadah (Al-Qur'an, Dzikir Pagi & Petang) */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm">
        {/* Header gradient strip */}
        <div
          className="px-4 py-3.5 text-white"
          style={{
            background: 'linear-gradient(135deg, #1E3A5F 0%, #244C7A 58%, #0D9488 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: GOLD }}
              >
                <Users size={18} strokeWidth={2} />
              </span>
              <div>
                <p className="text-sm font-black tracking-tight text-white">
                  Rekap Pengguna Ibadah
                </p>
                <p className="text-[11px] font-medium text-white/80">
                  Min. 2 menit baca/dengar · Server 1 &amp; Server 2
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[10.5px] font-bold text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
              Hari Ini
            </span>
          </div>
        </div>

        <div className="p-4">
          {/* Ringkasan Hari Ini */}
          <div className="space-y-3">
            {/* Baca Al-Qur'an */}
            <div
              className="rounded-xl border border-emerald-200/90 p-3.5"
              style={{
                background: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDFA 55%, #FFFFFF 100%)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                    <BookOpen size={16} strokeWidth={2} />
                  </span>
                  <div>
                    <span className="block text-xs font-black" style={{ color: NAVY }}>
                      Baca Al-Qur’an
                    </span>
                    <span className="block text-[10px] font-semibold text-emerald-700">
                      Statistik tilawah hari ini
                    </span>
                  </div>
                </div>
                <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">
                  Server 1
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-emerald-200/80 bg-white px-2.5 py-2 text-center shadow-2xs">
                  <p className="text-[10px] font-bold text-emerald-700">Selesai / ≥2m</p>
                  <p className="mt-0.5 text-lg font-black tabular-nums text-emerald-700">
                    {practiceRecap.liveLocal.quranDone.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-200/80 bg-white px-2.5 py-2 text-center shadow-2xs">
                  <p className="text-[10px] font-bold text-sky-700">Sedang Baca</p>
                  <p className="mt-0.5 flex items-center justify-center gap-1 text-lg font-black tabular-nums text-sky-800">
                    {practiceRecap.liveLocal.quranActive > 0 && (
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    )}
                    {practiceRecap.liveLocal.quranActive.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200/80 bg-white px-2.5 py-2 text-center shadow-2xs">
                  <p className="text-[10px] font-bold text-amber-700">Terlama</p>
                  <p className="mt-0.5 flex items-center justify-center gap-1 text-sm font-black tabular-nums text-amber-800">
                    <Clock size={12} strokeWidth={2} className="text-amber-600" />
                    {practiceRecap.liveLocal.quranMaxSec > 0
                      ? formatDuration(practiceRecap.liveLocal.quranMaxSec)
                      : '-'}
                  </p>
                </div>
              </div>
            </div>

            {/* Dzikir Pagi & Petang: kartu berwarna dengan perbandingan Server 1 vs Server 2 */}
            {[
              {
                label: 'Dzikir Pagi',
                subtitle: 'Pembaca & pendengar pagi ini',
                icon: <Sun size={16} strokeWidth={2} />,
                iconBg: 'linear-gradient(135deg, #F59E0B 0%, #EA580C 100%)',
                cardGradient: 'linear-gradient(135deg, #FFFBEB 0%, #FFF7ED 55%, #FFFFFF 100%)',
                borderClass: 'border-amber-200/90',
                accentColor: '#B45309',
                server1Done: practiceRecap.liveLocal.pagiDone,
                server1Active: practiceRecap.liveLocal.activePagi,
                server2Done: practiceRecap.liveMisykat.pagiDone,
                server2Active: practiceRecap.liveMisykat.activePagi,
              },
              {
                label: 'Dzikir Petang',
                subtitle: 'Pembaca & pendengar petang ini',
                icon: <MoonStar size={16} strokeWidth={2} />,
                iconBg: 'linear-gradient(135deg, #4338CA 0%, #1E3A5F 100%)',
                cardGradient: 'linear-gradient(135deg, #EEF2FF 0%, #F1F5F9 55%, #FFFFFF 100%)',
                borderClass: 'border-indigo-200/90',
                accentColor: '#3730A3',
                server1Done: practiceRecap.liveLocal.petangDone,
                server1Active: practiceRecap.liveLocal.activePetang,
                server2Done: practiceRecap.liveMisykat.petangDone,
                server2Active: practiceRecap.liveMisykat.activePetang,
              },
            ].map((dz) => {
              const totalDone = dz.server1Done + dz.server2Done;
              const totalActive = dz.server1Active + dz.server2Active;
              const s1Pct = totalDone > 0 ? Math.round((dz.server1Done / totalDone) * 100) : 0;
              const s2Pct = totalDone > 0 ? 100 - s1Pct : 0;
              return (
                <div
                  key={dz.label}
                  className={`rounded-xl border ${dz.borderClass} p-3.5`}
                  style={{ background: dz.cardGradient }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                        style={{ background: dz.iconBg }}
                      >
                        {dz.icon}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black" style={{ color: NAVY }}>
                            {dz.label}
                          </span>
                          {totalActive > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 tabular-nums">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                              {totalActive} aktif
                            </span>
                          )}
                        </div>
                        <span className="block text-[10px] font-semibold" style={{ color: dz.accentColor }}>
                          {dz.subtitle}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 px-2.5 py-1 text-right shadow-2xs border border-white">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wide text-gray-400">
                        Total
                      </span>
                      <span className="text-lg font-black leading-none tabular-nums" style={{ color: NAVY }}>
                        {totalDone.toLocaleString('id-ID')}
                      </span>
                      <span className="ml-1 text-[10.5px] font-bold text-gray-500">org</span>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-sky-200/80 bg-white px-3 py-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-[10px] font-bold text-sky-900">
                          <span className="h-2 w-2 rounded-xs bg-[#1E3A5F]" />
                          Server 1
                        </span>
                        {totalDone > 0 && (
                          <span className="text-[10px] font-bold tabular-nums text-sky-700">
                            {s1Pct}%
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <p className="text-base font-black tabular-nums" style={{ color: NAVY }}>
                          {dz.server1Done.toLocaleString('id-ID')}{' '}
                          <span className="text-[10.5px] font-semibold text-gray-500">org</span>
                        </p>
                        {dz.server1Active > 0 && (
                          <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                            +{dz.server1Active} aktif
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-200/80 bg-white px-3 py-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-900">
                          <span className="h-2 w-2 rounded-xs bg-emerald-600" />
                          Server 2
                        </span>
                        {totalDone > 0 && (
                          <span className="text-[10px] font-bold tabular-nums text-emerald-700">
                            {s2Pct}%
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <p className="text-base font-black tabular-nums text-emerald-700">
                          {dz.server2Done.toLocaleString('id-ID')}{' '}
                          <span className="text-[10.5px] font-semibold text-emerald-600/80">org</span>
                        </p>
                        {dz.server2Active > 0 && (
                          <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                            +{dz.server2Active} aktif
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {totalDone > 0 && (
                    <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                      {dz.server1Done > 0 && (
                        <div
                          className="h-full transition-all"
                          style={{ width: `${s1Pct}%`, backgroundColor: NAVY }}
                        />
                      )}
                      {dz.server2Done > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${s2Pct}%` }}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Toggle Rekap Harian vs Mingguan */}
          <div className="mt-5 border-t border-gray-100 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold" style={{ color: NAVY }}>
                {recapPeriod === 'daily'
                  ? `Rincian Harian (${practiceRecap.dailyRows.length} hari)`
                  : 'Rincian Mingguan (4 minggu)'}
              </p>
              <div
                className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1"
                role="tablist"
                aria-label="Pilih rekap harian atau mingguan"
              >
                {[
                  { id: 'daily' as const, label: 'Harian' },
                  { id: 'weekly' as const, label: 'Mingguan' },
                ].map((tab) => {
                  const active = recapPeriod === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRecapPeriod(tab.id)}
                      className="min-h-[34px] rounded-lg px-3.5 text-[11px] font-extrabold transition-colors"
                      style={
                        active
                          ? { backgroundColor: NAVY, color: '#FFFFFF' }
                          : { color: '#4B5563' }
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {recapPeriod === 'daily' ? (
              <div className="mt-3 space-y-2.5">
                {practiceRecap.dailyRows.map((row, idx) => {
                  const isTodayRow = idx === 0;
                  const isYesterdayRow = idx === 1;
                  const headerBg = isTodayRow
                    ? 'bg-emerald-50 border-emerald-200/80'
                    : isYesterdayRow
                      ? 'bg-sky-50/70 border-sky-200/70'
                      : 'bg-gray-50/90 border-gray-200/70';
                  return (
                    <div
                      key={row.dateKey}
                      className={`overflow-hidden rounded-xl border ${headerBg}`}
                    >
                      <div className="flex items-center justify-between px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: isTodayRow
                                ? '#059669'
                                : isYesterdayRow
                                  ? '#0284C7'
                                  : '#94A3B8',
                            }}
                          />
                          <span
                            className="font-black"
                            style={{
                              color: isTodayRow ? '#047857' : isYesterdayRow ? '#0369A1' : NAVY,
                            }}
                          >
                            {row.label}
                          </span>
                        </div>
                        <span className="text-[10.5px] font-bold tabular-nums text-gray-500">
                          {row.dateKey}
                        </span>
                      </div>

                      <div className="divide-y divide-gray-100 bg-white px-3">
                        {/* Al-Qur'an */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-700">
                              <BookOpen size={13} strokeWidth={2} />
                            </span>
                            Al-Qur’an
                          </span>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                              Server 1
                              {row.quranMaxSec > 0 ? ` · ${formatDuration(row.quranMaxSec)}` : ''}
                            </span>
                            <span className="min-w-[44px] text-right font-black text-emerald-700">
                              {row.serverQuran} org
                            </span>
                          </div>
                        </div>

                        {/* Dzikir Pagi */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-700">
                              <Sun size={13} strokeWidth={2} />
                            </span>
                            Dzikir Pagi
                          </span>
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                              S1 <strong className="font-black">{row.serverPagi}</strong>
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              S2 <strong className="font-black">{row.misykatPagi}</strong>
                            </span>
                            <span
                              className="min-w-[44px] text-right font-black"
                              style={{ color: NAVY }}
                            >
                              {row.totalPagi} org
                            </span>
                          </div>
                        </div>

                        {/* Dzikir Petang */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-indigo-700">
                              <MoonStar size={13} strokeWidth={2} />
                            </span>
                            Dzikir Petang
                          </span>
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                              S1 <strong className="font-black">{row.serverPetang}</strong>
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              S2 <strong className="font-black">{row.misykatPetang}</strong>
                            </span>
                            <span
                              className="min-w-[44px] text-right font-black"
                              style={{ color: NAVY }}
                            >
                              {row.totalPetang} org
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <p className="pt-1 text-center text-[10px] font-medium text-gray-400">
                  Keterangan: <strong className="text-sky-800">S1</strong> = Server 1 ·{' '}
                  <strong className="text-emerald-700">S2</strong> = Server 2
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {practiceRecap.weeklyRows.map((wk, idx) => {
                  const isThisWeek = idx === 0;
                  const wkHeaderBg = isThisWeek
                    ? 'bg-emerald-50 border-emerald-200/80'
                    : idx === 1
                      ? 'bg-sky-50/70 border-sky-200/70'
                      : 'bg-gray-50/90 border-gray-200/70';
                  return (
                    <div
                      key={wk.startKey}
                      className={`overflow-hidden rounded-xl border ${wkHeaderBg}`}
                    >
                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span
                          className="font-black"
                          style={{ color: isThisWeek ? '#047857' : NAVY }}
                        >
                          {wk.label}
                        </span>
                        <span className="text-[10.5px] font-bold tabular-nums text-gray-500">
                          {wk.rangeLabel}
                        </span>
                      </div>

                      <div className="divide-y divide-gray-100 bg-white px-3">
                        {/* Al-Qur'an */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-700">
                              <BookOpen size={13} strokeWidth={2} />
                            </span>
                            Al-Qur’an
                          </span>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                              Server 1 · {wk.quranDays} sesi
                              {wk.quranMaxSec > 0 ? ` · ${formatDuration(wk.quranMaxSec)}` : ''}
                            </span>
                            <span className="min-w-[44px] text-right font-black text-emerald-700">
                              {wk.quranUnique} org
                            </span>
                          </div>
                        </div>

                        {/* Dzikir Pagi */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-700">
                              <Sun size={13} strokeWidth={2} />
                            </span>
                            Dzikir Pagi
                          </span>
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                              S1 <strong className="font-black">{wk.pagiServerDays}</strong> (
                              {wk.pagiServerUnique} org)
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              S2 <strong className="font-black">{wk.pagiMisykatDays}</strong>
                            </span>
                            <span
                              className="min-w-[40px] text-right font-black"
                              style={{ color: NAVY }}
                            >
                              {wk.pagiTotalDays}x
                            </span>
                          </div>
                        </div>

                        {/* Dzikir Petang */}
                        <div className="flex items-center justify-between gap-2 py-2.5 text-[11px]">
                          <span className="flex items-center gap-2 font-extrabold text-gray-800">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-indigo-700">
                              <MoonStar size={13} strokeWidth={2} />
                            </span>
                            Dzikir Petang
                          </span>
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                              S1 <strong className="font-black">{wk.petangServerDays}</strong> (
                              {wk.petangServerUnique} org)
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              S2 <strong className="font-black">{wk.petangMisykatDays}</strong>
                            </span>
                            <span
                              className="min-w-[40px] text-right font-black"
                              style={{ color: NAVY }}
                            >
                              {wk.petangTotalDays}x
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <p className="pt-1 text-center text-[10px] font-medium text-gray-400">
                  Keterangan: <strong className="text-sky-800">S1</strong> = Server 1 ·{' '}
                  <strong className="text-emerald-700">S2</strong> = Server 2
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Grafik Tren Kunjungan Harian */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-extrabold" style={{ color: NAVY }}>
            Tren Kunjungan Harian
          </p>
          <span className="text-[11px] font-semibold text-gray-500">
            {range === '30d' ? '14 hari terakhir' : '7 hari terakhir'}
          </span>
        </div>

        <div className="mt-4 flex h-32 items-end gap-1.5">
          {analytics.dailySeries.map((d) => {
            const pct = Math.round((d.hits / analytics.maxDailyHits) * 100);
            const isTodayBar = d.dateKey === todayKey;
            return (
              <div key={d.dateKey} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] font-bold tabular-nums text-gray-600">
                  {d.hits > 0 ? d.hits : ''}
                </span>
                <div className="flex h-20 w-full items-end rounded-lg bg-gray-100 p-0.5">
                  <div
                    className="w-full rounded-md transition-all"
                    style={{
                      height: d.hits > 0 ? `${Math.max(10, pct)}%` : '0%',
                      backgroundColor: isTodayBar ? '#059669' : NAVY,
                    }}
                  />
                </div>
                <span
                  className="text-[9.5px] font-bold tabular-nums"
                  style={{ color: isTodayBar ? '#059669' : '#6B7280' }}
                >
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-4 border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-gray-700">Aktivitas Per Jam (00–23)</p>
            <span className="text-[11px] font-semibold text-gray-500 tabular-nums">
              Puncak {String(analytics.peakHour.hour).padStart(2, '0')}:00 ({analytics.peakHour.hits})
            </span>
          </div>
          <div className="mt-2 flex h-10 items-end gap-0.5">
            {analytics.hourBuckets.map((h) => {
              const barPct = Math.round((h.hits / analytics.maxHourHits) * 100);
              return (
                <div
                  key={h.hour}
                  title={`${String(h.hour).padStart(2, '0')}:00 — ${h.hits} kunjungan`}
                  className="flex h-full flex-1 items-end rounded-xs bg-gray-100"
                >
                  <div
                    className="w-full rounded-xs"
                    style={{
                      height: h.hits > 0 ? `${Math.max(12, barPct)}%` : '0%',
                      backgroundColor: h.hour === analytics.peakHour.hour && h.hits > 0 ? GOLD : NAVY,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[9px] font-semibold tabular-nums text-gray-400">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>23</span>
          </div>
        </div>
      </div>

      {/* 5. Halaman Paling Populer */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-sm font-extrabold" style={{ color: NAVY }}>
          Halaman Paling Populer
        </p>
        {analytics.topPages.length === 0 ? (
          <p className="mt-2 text-xs text-gray-500">Belum ada kunjungan pada rentang waktu ini.</p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {analytics.topPages.map((pg) => {
              const share = filteredEvents.length
                ? Math.round((pg.hits / filteredEvents.length) * 100)
                : 0;
              const avgPageSec = pg.hits > 0 ? Math.round(pg.totalSec / pg.hits) : 0;
              return (
                <div key={pg.label}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-bold text-gray-800">{pg.label}</span>
                    <span className="shrink-0 font-bold tabular-nums text-gray-600">
                      {pg.hits} hit · {pg.uniqueVisitors} org ({share}%)
                      {avgPageSec > 0 ? ` · ${formatDuration(avgPageSec)}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, share)}%`,
                        backgroundColor: NAVY,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. OS, Kota & Sumber Kunjungan */}
      <div className="grid grid-cols-1 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-sm font-extrabold" style={{ color: NAVY }}>
            Sistem Operasi &amp; Perangkat
          </p>
          {analytics.osList.length === 0 ? (
            <p className="mt-2 text-xs text-gray-500">Belum ada data perangkat.</p>
          ) : (
            <div className="mt-2.5 divide-y divide-gray-100">
              {analytics.osList.map((os) => (
                <div key={os.name} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-bold text-gray-700">{os.name}</span>
                  <span className="font-bold tabular-nums" style={{ color: NAVY }}>
                    {os.hits} hit
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-sm font-extrabold" style={{ color: NAVY }}>
            Kota Asal &amp; Sumber Kunjungan
          </p>
          <div className="mt-3 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-gray-500">
                  Kota Asal Pengunjung ({analytics.allCities.length})
                </p>
                <span className="text-[10px] font-semibold text-gray-400">Orang · Hit</span>
              </div>
              <div className="mt-1.5 divide-y divide-gray-100">
                {analytics.allCities.length === 0 ? (
                  <p className="py-1 text-xs text-gray-400">Belum ada data</p>
                ) : (
                  (showAllCities ? analytics.allCities : analytics.allCities.slice(0, 8)).map((c) => (
                    <div
                      key={c.name}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <span className="truncate font-semibold text-gray-800">{c.name}</span>
                      <span className="shrink-0 font-bold tabular-nums text-gray-900">
                        {c.uniqueVisitors} org <span className="text-gray-400">·</span>{' '}
                        <span style={{ color: NAVY }}>{c.hits}</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
              {analytics.allCities.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllCities((prev) => !prev)}
                  className="mt-2 min-h-[36px] w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-[11px] font-bold active:scale-[0.98]"
                  style={{ color: NAVY }}
                >
                  {showAllCities
                    ? 'Tampilkan 8 teratas'
                    : `Lihat semua kota (${analytics.allCities.length})`}
                </button>
              )}
            </div>

            <div className="border-t border-gray-100 pt-3">
              <p className="text-[11px] font-bold text-gray-500">Sumber Traffic</p>
              <div className="mt-1.5 divide-y divide-gray-100">
                {analytics.topReferrers.length === 0 ? (
                  <p className="py-1 text-xs text-gray-400">Belum ada data</p>
                ) : (
                  analytics.topReferrers.map((r) => (
                    <div
                      key={r.name}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <span className="truncate font-semibold text-gray-700">{r.name}</span>
                      <span className="shrink-0 font-bold tabular-nums text-gray-900">
                        {r.hits} hit
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Riwayat Kunjungan Terbaru */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-extrabold" style={{ color: NAVY }}>
            Kunjungan Terbaru
          </p>
          <span className="text-[11px] font-semibold text-gray-500 tabular-nums">15 terakhir</span>
        </div>
        {filteredEvents.length === 0 ? (
          <p className="mt-2 text-xs text-gray-500">Belum ada kunjungan tercatat.</p>
        ) : (
          <div className="mt-2.5 divide-y divide-gray-100">
            {filteredEvents.slice(0, 15).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold text-gray-800">{ev.pageLabel}</p>
                  <p className="truncate text-[11px] text-gray-500">
                    {ev.osFamily} · {ev.appMode === 'pwa' ? 'PWA' : 'Browser'}
                    {ev.durationSec && ev.durationSec > 0
                      ? ` · ${formatDuration(ev.durationSec)}`
                      : ''}
                    {ev.city ? ` · ${ev.city}` : ''}
                    {ev.isNewVisitor ? ' · Pengunjung Baru' : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold tabular-nums" style={{ color: NAVY }}>
                    {formatClockTime(ev.createdAtMs)}
                  </p>
                  <p className="text-[10px] tabular-nums text-gray-400">
                    {formatShortDate(getEventDateKey(ev))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 8. Pengaturan & Aksi Owner */}
      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-sm font-extrabold" style={{ color: NAVY }}>
          Pengaturan Owner
        </p>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-gray-800">Abaikan kunjungan Owner sendiri</p>
            <p className="text-[11px] text-gray-500">
              Saat sesi Owner aktif, aktivitas Anda tidak menambah hit counter
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={excludeOwnerVisits}
            disabled={savingSettings}
            onClick={() => void toggleExcludeOwner()}
            className="flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors"
            style={{ backgroundColor: excludeOwnerVisits ? '#059669' : '#D1D5DB' }}
          >
            <span
              className="h-6 w-6 rounded-full bg-white shadow transition-transform"
              style={{
                transform: excludeOwnerVisits ? 'translateX(24px)' : 'translateX(0px)',
              }}
            />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={filteredEvents.length === 0}
            onClick={handleExportCsv}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 text-xs font-bold text-gray-800 active:scale-[0.98] disabled:opacity-50"
          >
            <Download size={16} strokeWidth={1.75} style={{ color: NAVY }} />
            <span className="whitespace-nowrap">Unduh CSV</span>
          </button>

          <button
            type="button"
            onClick={logoutOwner}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 text-xs font-bold text-gray-800 active:scale-[0.98]"
          >
            <LogOut size={16} strokeWidth={1.75} style={{ color: '#DC2626' }} />
            <span className="whitespace-nowrap">Keluar Owner</span>
          </button>
        </div>

        {!usingEnvPasscode && (
          <div>
            <button
              type="button"
              onClick={() => {
                setShowChangePw((v) => !v);
                setLocalFormError(null);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-xs font-bold text-gray-700"
            >
              <KeyRound size={16} strokeWidth={1.75} style={{ color: NAVY }} />
              <span className="whitespace-nowrap">
                {showChangePw ? 'Tutup Ubah Password' : 'Ubah Password Owner'}
              </span>
            </button>

            {showChangePw && (
              <form
                onSubmit={handleChangePwSubmit}
                className="mt-2.5 space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3"
              >
                {(localFormError || authError) && (
                  <p className="text-xs font-semibold text-red-700">
                    {localFormError || authError}
                  </p>
                )}
                <input
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="Password saat ini"
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold"
                />
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="Password baru (min. 6 karakter)"
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold"
                />
                <input
                  type="password"
                  value={confirmNewPw}
                  onChange={(e) => setConfirmNewPw(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="min-h-[44px] w-full rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: NAVY }}
                >
                  {authLoading ? 'Menyimpan...' : 'Simpan Password Baru'}
                </button>
              </form>
            )}
          </div>
        )}

        {!confirmPurge ? (
          <button
            type="button"
            disabled={events.length === 0 && totalServerHits === 0}
            onClick={() => setConfirmPurge(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 text-xs font-bold text-red-700 active:scale-[0.98] disabled:opacity-50"
          >
            <Trash2 size={16} strokeWidth={1.75} />
            <span className="whitespace-nowrap">Bersihkan Log Kunjungan</span>
          </button>
        ) : (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-bold text-red-800">
              Pilih jenis pembersihan data kunjungan:
            </p>
            <div className="mt-2.5 flex flex-col gap-2">
              <button
                type="button"
                disabled={purging}
                onClick={() => void handlePurge(false)}
                className="min-h-[44px] w-full rounded-lg bg-white px-3 text-xs font-bold text-gray-800"
              >
                Hapus Log Saja (Total Counter Tetap)
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={() => void handlePurge(true)}
                className="min-h-[44px] w-full rounded-lg bg-red-600 px-3 text-xs font-bold text-white disabled:opacity-60"
              >
                {purging ? 'Menghapus...' : 'Reset Semua (Log + Total Counter ke 0)'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="min-h-[40px] w-full rounded-lg text-xs font-semibold text-gray-600"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnerAnalyticsPage() {
  return (
    <PageShell title="Analisa Pengunjung" bgClass="bg-gray-50">
      <AnalyticsErrorBoundary>
        <OwnerAnalyticsInner />
      </AnalyticsErrorBoundary>
    </PageShell>
  );
}
