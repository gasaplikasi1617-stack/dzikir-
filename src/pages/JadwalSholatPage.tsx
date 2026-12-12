import {
  Bell,
  BellOff,
  Crosshair,
  Loader2,
  MapPin,
  Settings,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdzanSettingsSheet } from '../components/AdzanSettingsSheet';
import { IconKiblat, IconMasjid, MisykatIcon } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { ADZAN_SOUNDS, scheduleTestAdzan, triggerTestAdzan } from '../utils/adzanNotifier';
import { showToast } from '../utils/dzikirStorage';
import {
  CALCULATION_METHODS,
  autoDetectGpsIfNeeded,
  detectGpsLocation,
  formatCityDisplayName,
  formatClock,
  formatCountdown,
  formatHijriDate,
  getAdzanSettings,
  getDailyPrayerSchedule,
  getNextPrayerInfo,
  getStoredLocation,
  saveAdzanSettings,
  subscribeAdzanSettings,
  subscribeLocationChange,
  type PrayerKey,
} from '../utils/prayerAndHijri';

const FULL_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function JadwalSholatPage() {
  const navigate = useNavigate();
  const [location, setLocation] = useState(() => getStoredLocation());
  const [settings, setSettings] = useState(() => getAdzanSettings());
  const [now, setNow] = useState(() => new Date());
  const [locating, setLocating] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'granted'
  );

  useEffect(() => {
    void autoDetectGpsIfNeeded();
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const u1 = subscribeLocationChange(() => setLocation(getStoredLocation()));
    const u2 = subscribeAdzanSettings(() => setSettings(getAdzanSettings()));
    return () => {
      window.clearInterval(timer);
      u1();
      u2();
    };
  }, []);

  const handleRequestNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        const next = { ...settings, browserNotification: true };
        setSettings(next);
        saveAdzanSettings(next);
        showToast('Notifikasi Diizinkan', 'Notifikasi sistem saat waktu adzan tiba kini aktif.', 2200);
      } else {
        showToast('Izin Ditolak', 'Popup adzan tetap tampil otomatis selama aplikasi terbuka.', 2400);
      }
    } catch {
      // ignore
    }
  };

  const schedule = useMemo(
    () => getDailyPrayerSchedule(location, now, settings),
    [location, now, settings]
  );

  const nextInfo = useMemo(
    () => getNextPrayerInfo(location, now, settings),
    [location, now, settings]
  );

  const activeMethodLabel =
    CALCULATION_METHODS.find((m) => m.id === settings.method)?.label ?? 'Kemenag RI';
  const activeSoundLabel =
    ADZAN_SOUNDS.find((s) => s.id === settings.soundId)?.label ?? 'Adzan Alafasy';

  const handleGpsRefresh = async () => {
    navigator.vibrate?.(10);
    setLocating(true);
    try {
      const next = await detectGpsLocation();
      setLocation(next);
      showToast('Lokasi GPS Diperbarui', `Jadwal sholat disesuaikan ke ${formatCityDisplayName(next)}.`, 2400);
    } catch {
      showToast(
        'Akses GPS Gagal',
        'Aktifkan izin lokasi di browser agar jadwal mengikuti lokasi GPS Anda.',
        2600
      );
    } finally {
      setLocating(false);
    }
  };

  const togglePrayerNotif = (key: PrayerKey) => {
    navigator.vibrate?.(8);
    const nextEnabled = !settings.prayers[key];
    const next = {
      ...settings,
      prayers: { ...settings.prayers, [key]: nextEnabled },
    };
    setSettings(next);
    saveAdzanSettings(next);
    const label = schedule.find((s) => s.key === key)?.label ?? key;
    showToast(
      `Adzan ${label}`,
      nextEnabled ? 'Popup & suara adzan diaktifkan.' : 'Notifikasi untuk waktu ini dimatikan.',
      1600
    );
  };

  const nowMs = now.getTime();

  return (
    <PageShell
      title="Jadwal Sholat & Adzan"
      bgClass="bg-gray-100"
      actions={
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/kiblat')}
            aria-label="Arah Kiblat"
            title="Arah Kiblat"
            className="p-2 text-white/90 active:bg-white/10"
          >
            <IconKiblat size={20} strokeWidth={1.65} style={{ color: GOLD }} />
          </button>
          <button
            type="button"
            disabled={locating}
            onClick={() => void handleGpsRefresh()}
            aria-label="Perbarui lokasi GPS"
            title="Perbarui lokasi GPS"
            className="p-2 text-white/90 active:bg-white/10 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
            ) : (
              <Crosshair size={18} strokeWidth={1.75} style={{ color: GOLD }} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Pengaturan Adzan & GPS"
            title="Setting Adzan"
            className="p-2 text-white/90 active:bg-white/10"
          >
            <Settings size={19} strokeWidth={1.75} />
          </button>
        </div>
      }
    >
      <div className="space-y-3.5 p-4 pb-24">
        {/* Location GPS Bar */}
        <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${NAVY}12` }}
          >
            <MapPin size={19} strokeWidth={1.75} style={{ color: NAVY }} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                {formatCityDisplayName(location)}
              </p>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={
                  location.source === 'gps'
                    ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                    : { backgroundColor: '#EEF3F9', color: NAVY }
                }
              >
                {location.source === 'gps' ? 'GPS' : 'Default'}
              </span>
            </div>
            <p className="truncate text-[11px] tabular-nums text-gray-500">
              {location.lat.toFixed(4)}, {location.lng.toFixed(4)} · {activeMethodLabel}
            </p>
          </div>
          <button
            type="button"
            disabled={locating}
            onClick={() => void handleGpsRefresh()}
            className="flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
            style={{ backgroundColor: NAVY }}
          >
            {locating ? (
              <Loader2 size={14} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
            ) : (
              <Crosshair size={14} strokeWidth={1.75} style={{ color: GOLD }} />
            )}
            <span>{locating ? 'GPS…' : 'GPS'}</span>
          </button>
        </div>

        {/* Hero Next Prayer Countdown */}
        <div
          className="rounded-2xl p-4 text-white shadow-md"
          style={{ background: `linear-gradient(145deg, #0D1A2C, ${NAVY} 62%, #2E5580)` }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] text-white/70">{FULL_DATE_FMT.format(now)}</p>
              <p className="text-xs font-semibold" style={{ color: GOLD }}>
                {formatHijriDate(now)}
              </p>
            </div>
            <span
              className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold"
              style={
                settings.enabled
                  ? { backgroundColor: 'rgba(232,185,48,0.2)', color: GOLD }
                  : { backgroundColor: 'rgba(255,255,255,0.12)', color: '#d1d5db' }
              }
            >
              {settings.enabled ? (
                <Bell size={12} strokeWidth={1.75} />
              ) : (
                <BellOff size={12} strokeWidth={1.75} />
              )}
              {settings.enabled ? 'Popup Adzan Aktif' : 'Popup Nonaktif'}
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-white/75">Waktu Sholat Berikutnya</p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <p className="text-2xl font-black tracking-tight">{nextInfo.next.label}</p>
                <span
                  dir="rtl"
                  className="text-base font-medium"
                  style={{ fontFamily: "'Noto Naskh Arabic', serif", color: GOLD }}
                >
                  {nextInfo.next.arabicLabel}
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-black tabular-nums leading-none" style={{ color: GOLD }}>
                {formatClock(nextInfo.next.time)}
              </p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white/85">
                −{formatCountdown(nextInfo.remainingMs)}
              </p>
            </div>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-700"
              style={{ width: `${nextInfo.progressPct}%`, backgroundColor: GOLD }}
            />
          </div>
        </div>

        {/* Permission Prompt for Automatic System Notifications */}
        {settings.enabled && notifPerm === 'default' && (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <Bell size={19} strokeWidth={1.75} className="shrink-0 text-amber-700" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-amber-950">
                Izinkan Notifikasi Sistem
              </p>
              <p className="text-[11px] leading-snug text-amber-800">
                Agar pengingat adzan muncul di bar notifikasi HP/browser saat aplikasi di latar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestNotif()}
              className="shrink-0 rounded-xl px-3 py-2 text-xs font-black active:scale-95"
              style={{ backgroundColor: NAVY, color: '#fff' }}
            >
              Izinkan
            </button>
          </div>
        )}

        {/* Daily Prayer Times List */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <p className="text-sm font-extrabold" style={{ color: NAVY }}>
              Jadwal Hari Ini
            </p>
            {settings.offsetMinutes !== 0 && (
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[10px] font-bold text-gray-600">
                Koreksi {settings.offsetMinutes > 0 ? `+${settings.offsetMinutes}` : settings.offsetMinutes} mnt
              </span>
            )}
          </div>

          <div className="divide-y divide-gray-100">
            {schedule.map((item) => {
              const isNext =
                item.key === nextInfo.next.key &&
                item.time.getTime() === nextInfo.next.time.getTime();
              const isPast = item.time.getTime() <= nowMs;
              const adzanOn =
                item.isAdzanPrayer &&
                settings.enabled &&
                settings.prayers[item.key as PrayerKey];

              return (
                <div
                  key={item.key}
                  className="flex items-center gap-3 px-4 py-3"
                  style={
                    isNext
                      ? { backgroundColor: `${GOLD}18` }
                      : isPast
                        ? { opacity: 0.65 }
                        : undefined
                  }
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={
                      isNext
                        ? { backgroundColor: NAVY, color: GOLD }
                        : { backgroundColor: '#f3f4f6', color: NAVY }
                    }
                  >
                    <MisykatIcon name={item.icon} size={18} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold" style={{ color: NAVY }}>
                        {item.label}
                      </p>
                      <span
                        dir="rtl"
                        className="text-xs text-gray-400"
                        style={{ fontFamily: "'Noto Naskh Arabic', serif" }}
                      >
                        {item.arabicLabel}
                      </span>
                      {isNext && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: GOLD, color: NAVY }}
                        >
                          Berikutnya
                        </span>
                      )}
                    </div>
                  </div>

                  <p
                    className="text-base font-black tabular-nums"
                    style={{ color: isNext ? NAVY : '#374151' }}
                  >
                    {formatClock(item.time)}
                  </p>

                  {item.isAdzanPrayer ? (
                    <button
                      type="button"
                      onClick={() => togglePrayerNotif(item.key as PrayerKey)}
                      aria-label={`Notifikasi adzan ${item.label}: ${adzanOn ? 'aktif' : 'nonaktif'}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors active:scale-90"
                      style={
                        adzanOn
                          ? { backgroundColor: `${NAVY}14`, color: NAVY }
                          : { backgroundColor: '#f3f4f6', color: '#9ca3af' }
                      }
                    >
                      {adzanOn ? (
                        <Volume2 size={16} strokeWidth={1.75} />
                      ) : (
                        <VolumeX size={16} strokeWidth={1.75} />
                      )}
                    </button>
                  ) : (
                    <span className="w-8 shrink-0 text-center text-[10px] font-semibold text-gray-400">
                      Info
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary & Quick Settings / Test Actions */}
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold" style={{ color: NAVY }}>
                Setelan Suara &amp; Popup Adzan
              </p>
              <p className="truncate text-[11px] text-gray-500">
                {activeSoundLabel} · Volume {Math.round(settings.volume * 100)}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold active:scale-95"
              style={{ backgroundColor: '#EEF3F9', color: NAVY }}
            >
              Atur
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold text-white active:scale-[0.98]"
              style={{ backgroundColor: NAVY }}
            >
              <Settings size={15} strokeWidth={1.75} style={{ color: GOLD }} />
              Setting Adzan
            </button>
            <button
              type="button"
              onClick={() => triggerTestAdzan((nextInfo.next.key as PrayerKey) || 'dhuhr', true)}
              className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black active:scale-[0.98]"
              style={{ backgroundColor: GOLD, color: NAVY }}
            >
              <Bell size={15} strokeWidth={1.75} />
              Tes Popup Adzan
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              scheduleTestAdzan(5000, (nextInfo.next.key as PrayerKey) || 'dhuhr');
              showToast(
                'Tes Otomatis Dijadwalkan',
                'Notifikasi & suara adzan akan muncul otomatis 5 detik lagi.',
                4500
              );
            }}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 py-2 text-[11px] font-bold active:scale-[0.98]"
            style={{ color: NAVY }}
          >
            <Timer size={14} strokeWidth={1.75} />
            Simulasi Adzan Otomatis (5 Detik Lagi)
          </button>
        </div>

        {/* Shortcuts to Arah Kiblat & Masjid Terdekat */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/kiblat')}
            className="flex items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-sm active:scale-[0.98]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: '#059669' }}
            >
              <IconKiblat size={20} strokeWidth={1.65} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-extrabold" style={{ color: NAVY }}>
                Arah Kiblat
              </span>
              <span className="block truncate text-[10px] text-gray-500">Kompas akurat</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/masjid-terdekat')}
            className="flex items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-sm active:scale-[0.98]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: NAVY }}
            >
              <IconMasjid size={20} strokeWidth={1.65} style={{ color: GOLD }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-extrabold" style={{ color: NAVY }}>
                Cari Masjid
              </span>
              <span className="block truncate text-[10px] text-gray-500">Peta &amp; Rute</span>
            </span>
          </button>
        </div>
      </div>

      <TrackerFab current="jadwal-sholat" />
      <AdzanSettingsSheet open={showSettings} onClose={() => setShowSettings(false)} />
    </PageShell>
  );
}
