import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { AnalyticsErrorBoundary, useOwnerAuth } from '../components/OwnerAuthProvider';
import { PageShell } from '../components/PageShell';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { db, handleFirestoreError, OperationType, OWNER_EMAIL } from '../lib/firebase';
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

function OwnerAnalyticsInner() {
  const { user, isAuthReady, isOwner, signingIn, authError, loginAsOwner, logoutOwner } =
    useOwnerAuth();

  const [totalServerHits, setTotalServerHits] = useState<number | null>(null);
  const [events, setEvents] = useState<VisitEventRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [range, setRange] = useState<RangeFilter>('7d');
  const [excludeOwnerVisits, setExcludeOwnerVisits] = useState<boolean>(() =>
    getCachedExcludeOwnerVisits()
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Sync admin registry & owner settings once verified Owner signs in
  useEffect(() => {
    if (!isAuthReady || !isOwner || !user) return;
    let cancelled = false;

    const ensureOwnerRecords = async () => {
      try {
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            email: user.email || OWNER_EMAIL,
            role: 'owner',
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
      }

      try {
        const cfgRef = doc(db, 'owner_settings', 'main');
        const cfgSnap = await getDoc(cfgRef);
        if (cfgSnap.exists()) {
          const val = cfgSnap.data()?.excludeOwnerVisits;
          if (!cancelled && typeof val === 'boolean') {
            setExcludeOwnerVisits(val);
            setCachedExcludeOwnerVisits(val);
          }
        } else {
          await setDoc(cfgRef, {
            ownerEmail: user.email || OWNER_EMAIL,
            excludeOwnerVisits: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'owner_settings/main');
      }
    };

    void ensureOwnerRecords();
    return () => {
      cancelled = true;
    };
  }, [isAuthReady, isOwner, user]);

  // Fetch exact server count + live onSnapshot stream ONLY for verified Owner
  useEffect(() => {
    if (!isAuthReady || !isOwner) {
      setEvents([]);
      setTotalServerHits(null);
      return;
    }

    setLoadingData(true);
    let active = true;

    const loadTotalCount = async () => {
      try {
        const snap = await getCountFromServer(collection(db, 'visit_events'));
        if (active) setTotalServerHits(snap.data().count);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'visit_events');
      }
    };
    void loadTotalCount();

    const q = query(collection(db, 'visit_events'), orderBy('createdAt', 'desc'), limit(1000));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const rows: VisitEventRow[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const ts = raw.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            visitorId: String(raw.visitorId ?? ''),
            sessionId: String(raw.sessionId ?? ''),
            path: String(raw.path ?? '/'),
            pageLabel: String(raw.pageLabel ?? 'Halaman'),
            dateKey: String(raw.dateKey ?? ''),
            hour: typeof raw.hour === 'number' ? raw.hour : 0,
            deviceType: (raw.deviceType as DeviceType) || 'mobile',
            osFamily: (raw.osFamily as OsFamily) || 'Lainnya',
            appMode: (raw.appMode as AppMode) || 'browser',
            referrerHost: String(raw.referrerHost ?? 'direct'),
            city: String(raw.city ?? ''),
            isNewVisitor: Boolean(raw.isNewVisitor),
            createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        });
        setEvents(rows);
        setLoadingData(false);
        void loadTotalCount();
      },
      (err) => {
        setLoadingData(false);
        handleFirestoreError(err, OperationType.LIST, 'visit_events');
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [isAuthReady, isOwner, refreshTick]);

  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => getDateKeyOffset(1), []);
  const start7dKey = useMemo(() => getDateKeyOffset(6), []);
  const start30dKey = useMemo(() => getDateKeyOffset(29), []);

  const filteredEvents = useMemo(() => {
    if (range === 'today') return events.filter((e) => e.dateKey === todayKey);
    if (range === '7d') return events.filter((e) => e.dateKey >= start7dKey);
    if (range === '30d') return events.filter((e) => e.dateKey >= start30dKey);
    return events;
  }, [events, range, todayKey, start7dKey, start30dKey]);

  const analytics = useMemo(() => {
    const todayHits = events.filter((e) => e.dateKey === todayKey);
    const yesterdayHits = events.filter((e) => e.dateKey === yesterdayKey);
    const todayUnique = new Set(todayHits.map((e) => e.visitorId)).size;

    const uniqueVisitors = new Set(filteredEvents.map((e) => e.visitorId)).size;
    const uniqueSessions = new Set(filteredEvents.map((e) => e.sessionId)).size;
    const newVisitors = filteredEvents.filter((e) => e.isNewVisitor).length;
    const pwaHits = filteredEvents.filter((e) => e.appMode === 'pwa').length;
    const pwaPct = filteredEvents.length
      ? Math.round((pwaHits / filteredEvents.length) * 100)
      : 0;

    // Daily trend series (7 or 14 days depending on range)
    const spanDays = range === '30d' ? 14 : 7;
    const dailySeries: Array<{ dateKey: string; label: string; hits: number; unique: number }> = [];
    for (let i = spanDays - 1; i >= 0; i--) {
      const dk = getDateKeyOffset(i);
      const dayRows = events.filter((e) => e.dateKey === dk);
      dailySeries.push({
        dateKey: dk,
        label: formatShortDate(dk),
        hits: dayRows.length,
        unique: new Set(dayRows.map((r) => r.visitorId)).size,
      });
    }
    const maxDailyHits = Math.max(1, ...dailySeries.map((d) => d.hits));

    // Peak hours 0..23
    const hourBuckets = Array.from({ length: 24 }, (_, hr) => ({ hour: hr, hits: 0 }));
    for (const ev of filteredEvents) {
      if (ev.hour >= 0 && ev.hour <= 23) hourBuckets[ev.hour].hits += 1;
    }
    const maxHourHits = Math.max(1, ...hourBuckets.map((h) => h.hits));
    const peakHour = hourBuckets.reduce(
      (best, cur) => (cur.hits > best.hits ? cur : best),
      hourBuckets[0]
    );

    // Top pages
    const pageMap = new Map<string, { label: string; path: string; hits: number }>();
    for (const ev of filteredEvents) {
      const key = ev.pageLabel || ev.path;
      const cur = pageMap.get(key);
      if (cur) cur.hits += 1;
      else pageMap.set(key, { label: key, path: ev.path, hits: 1 });
    }
    const topPages = Array.from(pageMap.values())
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 8);

    // OS breakdown
    const osMap = new Map<string, number>();
    for (const ev of filteredEvents) {
      osMap.set(ev.osFamily, (osMap.get(ev.osFamily) ?? 0) + 1);
    }
    const osList = Array.from(osMap.entries())
      .map(([name, hits]) => ({ name, hits }))
      .sort((a, b) => b.hits - a.hits);

    // Cities
    const cityMap = new Map<string, number>();
    for (const ev of filteredEvents) {
      const c = ev.city.trim() || 'Tidak diketahui';
      cityMap.set(c, (cityMap.get(c) ?? 0) + 1);
    }
    const topCities = Array.from(cityMap.entries())
      .map(([name, hits]) => ({ name, hits }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 6);

    // Referrers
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
      .slice(0, 5);

    return {
      todayHits: todayHits.length,
      yesterdayHits: yesterdayHits.length,
      todayUnique,
      uniqueVisitors,
      uniqueSessions,
      newVisitors,
      pwaHits,
      pwaPct,
      dailySeries,
      maxDailyHits,
      hourBuckets,
      maxHourHits,
      peakHour,
      topPages,
      osList,
      topCities,
      topReferrers,
    };
  }, [events, filteredEvents, range, todayKey, yesterdayKey]);

  const toggleExcludeOwner = async () => {
    if (!user || savingSettings) return;
    const nextVal = !excludeOwnerVisits;
    setSavingSettings(true);
    try {
      await setDoc(
        doc(db, 'owner_settings', 'main'),
        {
          ownerEmail: user.email || OWNER_EMAIL,
          excludeOwnerVisits: nextVal,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setExcludeOwnerVisits(nextVal);
      setCachedExcludeOwnerVisits(nextVal);
      showToast(
        'Pengaturan Disimpan',
        nextVal
          ? 'Kunjungan Owner tidak dihitung ke dalam hide counter.'
          : 'Semua kunjungan Owner ikut dihitung.',
        2200
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'owner_settings/main');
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
      'Pengunjung Baru',
      'ID Pengunjung',
    ];
    const escapeCsv = (val: string | number | boolean) =>
      `"${String(val).replace(/"/g, '""')}"`;
    const rows = filteredEvents.map((e) =>
      [
        formatDateTimeFull(e.createdAtMs),
        e.dateKey,
        e.pageLabel,
        e.path,
        e.appMode === 'pwa' ? 'PWA Android/App' : 'Browser',
        e.osFamily,
        e.deviceType,
        e.city || '-',
        e.referrerHost,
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

  const handlePurgeAll = async () => {
    if (!isOwner || purging || events.length === 0) return;
    setPurging(true);
    try {
      const targets = events.slice(0, 200);
      await Promise.all(targets.map((ev) => deleteDoc(doc(db, 'visit_events', ev.id))));
      setConfirmPurge(false);
      setRefreshTick((t) => t + 1);
      showToast('Data Dibersihkan', `${targets.length} log kunjungan dihapus.`, 2400);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'visit_events');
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
          <i className="ri-loader-4-line animate-spin" style={{ fontSize: 28 }} />
        </div>
        <p className="mt-3 text-sm font-extrabold" style={{ color: NAVY }}>
          Memeriksa Akses Owner...
        </p>
      </div>
    );
  }

  // Gate 1: Not logged in
  if (!user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-5">
        <div className="w-full rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{ backgroundColor: NAVY, color: GOLD }}
          >
            <i className="ri-lock-2-fill" style={{ fontSize: 30 }} />
          </div>
          <h2 className="mt-4 text-lg font-black tracking-tight" style={{ color: NAVY }}>
            Hide Counter &amp; Analisa Owner
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
            Penghitung kunjungan berjalan tersembunyi di latar belakang dan data statistik hanya
            dapat dilihat oleh pemilik aplikasi yang terverifikasi.
          </p>

          {authError && (
            <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void loginAsOwner()}
            className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
            style={{ backgroundColor: NAVY }}
          >
            <i className="ri-google-fill" style={{ fontSize: 18, color: GOLD }} />
            <span className="whitespace-nowrap">
              {signingIn ? 'Membuka Login Google...' : 'Masuk dengan Google (Owner)'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // Gate 2: Logged in with non-owner email
  if (!isOwner) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-5">
        <div className="w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <i className="ri-shield-cross-fill" style={{ fontSize: 30 }} />
          </div>
          <h2 className="mt-4 text-lg font-black text-red-700">Akses Ditolak</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
            Akun <b>{user.email || 'ini'}</b> tidak memiliki izin Owner. Hide counter dan data
            pengunjung tetap terkunci dan hanya dapat dibuka oleh akun Owner utama.
          </p>
          <button
            type="button"
            onClick={() => void logoutOwner()}
            className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-3 text-sm font-bold text-white active:scale-[0.98]"
          >
            <i className="ri-logout-box-r-line" style={{ fontSize: 18 }} />
            <span className="whitespace-nowrap">Keluar &amp; Ganti Akun</span>
          </button>
        </div>
      </div>
    );
  }

  const totalHitsDisplay = totalServerHits ?? events.length;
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
              {totalHitsDisplay.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs font-medium text-white/85">
              Total kunjungan tercatat{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="font-bold" style={{ color: GOLD }}>
                Tersembunyi dari publik
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Muat ulang data analisa"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white active:scale-95"
          >
            <i
              className={`ri-refresh-line ${loadingData ? 'animate-spin' : ''}`}
              style={{ fontSize: 20 }}
            />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/20 pt-3 text-[11px] font-semibold text-white/90 tabular-nums">
          <span>Hari ini: {analytics.todayHits.toLocaleString('id-ID')}</span>
          <span aria-hidden="true">·</span>
          <span>Unik hari ini: {analytics.todayUnique.toLocaleString('id-ID')}</span>
          <span aria-hidden="true">·</span>
          <span>{user.email}</span>
        </div>
      </div>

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
                active
                  ? { backgroundColor: NAVY, color: '#FFFFFF' }
                  : { color: '#4B5563' }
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

        {/* Distribusi Jam Aktif 00-23 */}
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

      {/* 5. Halaman Paling Sering Dibuka */}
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
              return (
                <div key={pg.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-bold text-gray-800">{pg.label}</span>
                    <span className="shrink-0 font-bold tabular-nums text-gray-600">
                      {pg.hits} ({share}%)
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
            Kota &amp; Sumber Kunjungan
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-bold text-gray-500">Kota Teratas</p>
              <div className="mt-1.5 space-y-1.5">
                {analytics.topCities.length === 0 ? (
                  <p className="text-xs text-gray-400">Belum ada data</p>
                ) : (
                  analytics.topCities.map((c) => (
                    <div key={c.name} className="flex items-center justify-between gap-1 text-xs">
                      <span className="truncate font-semibold text-gray-700">{c.name}</span>
                      <span className="shrink-0 font-bold tabular-nums text-gray-900">
                        {c.hits}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold text-gray-500">Sumber Traffic</p>
              <div className="mt-1.5 space-y-1.5">
                {analytics.topReferrers.length === 0 ? (
                  <p className="text-xs text-gray-400">Belum ada data</p>
                ) : (
                  analytics.topReferrers.map((r) => (
                    <div key={r.name} className="flex items-center justify-between gap-1 text-xs">
                      <span className="truncate font-semibold text-gray-700">{r.name}</span>
                      <span className="shrink-0 font-bold tabular-nums text-gray-900">
                        {r.hits}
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
          <span className="text-[11px] font-semibold text-gray-500 tabular-nums">
            15 terakhir
          </span>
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
                    {ev.city ? ` · ${ev.city}` : ''}
                    {ev.isNewVisitor ? ' · Pengunjung Baru' : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold tabular-nums" style={{ color: NAVY }}>
                    {formatClockTime(ev.createdAtMs)}
                  </p>
                  <p className="text-[10px] tabular-nums text-gray-400">
                    {formatShortDate(ev.dateKey)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 8. Pengaturan & Aksi Owner */}
      <div className="rounded-2xl bg-white p-4 shadow-sm space-y-3">
        <p className="text-sm font-extrabold" style={{ color: NAVY }}>
          Pengaturan Owner
        </p>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-gray-800">Abaikan kunjungan Owner sendiri</p>
            <p className="text-[11px] text-gray-500">
              Saat login sebagai Owner, aktivitas Anda tidak menambah hit counter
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
            <i className="ri-download-2-line" style={{ fontSize: 16, color: NAVY }} />
            <span className="whitespace-nowrap">Unduh CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void logoutOwner()}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 text-xs font-bold text-gray-800 active:scale-[0.98]"
          >
            <i className="ri-logout-box-r-line" style={{ fontSize: 16, color: '#DC2626' }} />
            <span className="whitespace-nowrap">Keluar Owner</span>
          </button>
        </div>

        {!confirmPurge ? (
          <button
            type="button"
            disabled={events.length === 0}
            onClick={() => setConfirmPurge(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 text-xs font-bold text-red-700 active:scale-[0.98] disabled:opacity-50"
          >
            <i className="ri-delete-bin-6-line" style={{ fontSize: 16 }} />
            <span className="whitespace-nowrap">Bersihkan Log Kunjungan</span>
          </button>
        ) : (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-bold text-red-800">
              Hapus hingga 200 log kunjungan terbaru dari database?
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="min-h-[44px] flex-1 rounded-lg bg-white px-3 text-xs font-bold text-gray-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={() => void handlePurgeAll()}
                className="min-h-[44px] flex-1 rounded-lg bg-red-600 px-3 text-xs font-bold text-white disabled:opacity-60"
              >
                {purging ? 'Menghapus...' : 'Ya, Hapus'}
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
