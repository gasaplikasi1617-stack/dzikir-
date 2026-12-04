import {
  Bell,
  BellOff,
  CheckCircle2,
  Crosshair,
  Download,
  Loader2,
  MapPin,
  Play,
  Square,
  Timer,
  X,
} from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import {
  ADZAN_SOUNDS,
  cacheAdzanAudio,
  getAdzanState,
  isAdzanAudioCached,
  scheduleTestAdzan,
  setAdzanAudioVolumeLive,
  stopAdzanSound,
  subscribeAdzanState,
  togglePreviewAdzanSound,
  triggerTestAdzan,
} from '../utils/adzanNotifier';
import { showToast } from '../utils/dzikirStorage';
import {
  CALCULATION_METHODS,
  detectGpsLocation,
  formatCityDisplayName,
  getAdzanSettings,
  saveAdzanSettings,
  subscribeAdzanSettings,
  subscribeLocationChange,
  getStoredLocation,
  type AdzanSettings,
  type PrayerKey,
} from '../utils/prayerAndHijri';
import { useSheetDrag } from '../utils/sheetDrag';

const PRAYER_LABELS: Array<{ key: PrayerKey; label: string }> = [
  { key: 'fajr', label: 'Subuh' },
  { key: 'dhuhr', label: 'Dzuhur' },
  { key: 'asr', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isya' },
];

export function AdzanSettingsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const sheet = useSheetDrag(open, () => {
    stopAdzanSound();
    onClose();
  });

  const [settings, setSettings] = useState<AdzanSettings>(() => getAdzanSettings());
  const [location, setLocation] = useState(() => getStoredLocation());
  const [locating, setLocating] = useState(false);
  const [cachingSound, setCachingSound] = useState(false);
  const [soundCached, setSoundCached] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const adzanState = useSyncExternalStore(subscribeAdzanState, getAdzanState, getAdzanState);

  useEffect(() => {
    if (!open) return;
    setSettings(getAdzanSettings());
    setLocation(getStoredLocation());
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }
    const u1 = subscribeAdzanSettings(() => setSettings(getAdzanSettings()));
    const u2 = subscribeLocationChange(() => setLocation(getStoredLocation()));
    return () => {
      u1();
      u2();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void isAdzanAudioCached(settings.soundId).then((ok) => {
      if (active) setSoundCached(ok);
    });
    return () => {
      active = false;
    };
  }, [open, settings.soundId]);

  if (!open) return null;

  const updateSettings = (patch: Partial<AdzanSettings>) => {
    const next: AdzanSettings = {
      ...settings,
      ...patch,
      prayers: patch.prayers ? { ...settings.prayers, ...patch.prayers } : settings.prayers,
    };
    setSettings(next);
    saveAdzanSettings(next);
  };

  const handleDetectGps = async () => {
    navigator.vibrate?.(10);
    setLocating(true);
    try {
      const next = await detectGpsLocation();
      setLocation(next);
      showToast('Lokasi GPS Aktif', `Jadwal sholat & adzan disesuaikan ke ${formatCityDisplayName(next)}.`, 2400);
    } catch {
      showToast(
        'Gagal Mengakses GPS',
        'Pastikan izin lokasi browser aktif lalu coba perbarui GPS kembali.',
        2800
      );
    } finally {
      setLocating(false);
    }
  };

  const handleRequestBrowserNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Info', 'Browser ini tidak mendukung notifikasi sistem.', 2200);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        updateSettings({ browserNotification: true });
        showToast('Notifikasi Aktif', 'Notifikasi browser untuk waktu adzan diaktifkan.', 2200);
      } else {
        showToast('Izin Belum Diberikan', 'Popup adzan tetap tampil otomatis di dalam aplikasi.', 2400);
      }
    } catch {
      // ignore
    }
  };

  const handleCacheSelectedSound = async () => {
    setCachingSound(true);
    const ok = await cacheAdzanAudio(settings.soundId);
    setCachingSound(false);
    setSoundCached(ok);
    showToast(
      ok ? 'Adzan Tersimpan Offline' : 'Gagal Mengunduh',
      ok
        ? 'Suara adzan kini dapat diputar meski perangkat sedang offline.'
        : 'Periksa koneksi internet Anda lalu coba lagi.',
      2200
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/45`}
      />
      <div
        ref={sheet.panelRef}
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[90%] flex-col rounded-t-[24px] bg-white`}
        style={{ animationDuration: sheet.closing ? undefined : '420ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cursor-grab touch-none border-b border-gray-100 px-5 pb-3 pt-3" {...sheet.dragHandlers}>
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-base font-extrabold" style={{ color: NAVY }}>
                Pengaturan Adzan &amp; Lokasi GPS
              </p>
              <p className="text-[11px] text-gray-500">
                Sesuaikan jadwal sholat GPS, notifikasi popup, dan suara adzan.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup pengaturan adzan"
              onClick={sheet.close}
              className="p-1 text-gray-400 hover:text-gray-700"
            >
              <X size={21} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-8 pt-4">
          {/* 1. Lokasi GPS */}
          <section>
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
                Lokasi Jadwal Sholat (GPS)
              </p>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={
                  location.source === 'gps'
                    ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                    : { backgroundColor: '#EEF3F9', color: NAVY }
                }
              >
                {location.source === 'gps' ? 'GPS Aktif' : 'Default'}
              </span>
            </div>

            <div className="mt-2 rounded-2xl border border-gray-200 bg-gray-50 p-3.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${NAVY}14` }}
                >
                  <MapPin size={18} strokeWidth={1.75} style={{ color: NAVY }} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold" style={{ color: NAVY }}>
                    {formatCityDisplayName(location)}
                  </p>
                  <p className="text-[11px] tabular-nums text-gray-500">
                    Koordinat: {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={locating}
                onClick={() => void handleDetectGps()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white active:scale-[0.98] disabled:opacity-60"
                style={{ backgroundColor: NAVY }}
              >
                {locating ? (
                  <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <Crosshair size={15} strokeWidth={1.75} />
                )}
                {locating ? 'Mendeteksi lokasi GPS…' : 'Perbarui Lokasi dengan GPS'}
              </button>
            </div>
          </section>

          {/* 2. Master Notifikasi & Popup */}
          <section className="border-t border-gray-100 pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
              Notifikasi Popup Waktu Adzan
            </p>
            <div className="mt-2 space-y-2.5">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3">
                <div>
                  <p className="text-sm font-bold" style={{ color: NAVY }}>
                    Aktifkan Popup &amp; Adzan Otomatis
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Muncul otomatis tepat saat masuk waktu sholat
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(e) => updateSettings({ enabled: e.target.checked })}
                  className="h-5 w-5 rounded"
                  style={{ accentColor: NAVY }}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-gray-200 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-gray-800">Getar saat Adzan Tiba</p>
                  <p className="text-[10px] text-gray-500">Getar singkat di perangkat Android</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.vibrate}
                  onChange={(e) => updateSettings({ vibrate: e.target.checked })}
                  className="h-4 w-4 rounded"
                  style={{ accentColor: NAVY }}
                />
              </label>

              <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-gray-800">Notifikasi Sistem Browser</p>
                  <p className="text-[10px] text-gray-500">
                    Status:{' '}
                    {notifPerm === 'granted'
                      ? 'Diizinkan'
                      : notifPerm === 'denied'
                        ? 'Ditolak di browser'
                        : 'Belum diizinkan'}
                  </p>
                </div>
                {notifPerm === 'granted' ? (
                  <input
                    type="checkbox"
                    checked={settings.browserNotification}
                    onChange={(e) => updateSettings({ browserNotification: e.target.checked })}
                    className="h-4 w-4 rounded"
                    style={{ accentColor: NAVY }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRequestBrowserNotif()}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                    style={{ backgroundColor: `${GOLD}33`, color: NAVY }}
                  >
                    Izinkan
                  </button>
                )}
              </div>

              <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-900">
                <p className="font-extrabold">Cara agar adzan muncul otomatis:</p>
                <p className="mt-0.5">
                  1) Pastikan <b>Popup &amp; Adzan Otomatis</b> aktif dan tekan <b>Izinkan</b> pada
                  Notifikasi Sistem Browser. 2) Biarkan halaman/PWA tetap berjalan (tidak ditutup paksa)
                  saat menunggu waktu sholat; browser memblokir alarm bila tab ditutup total.
                </p>
              </div>
            </div>
          </section>

          {/* 3. Per-Prayer Toggles */}
          <section className="border-t border-gray-100 pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
              Waktu Sholat yang Diingatkan
            </p>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {PRAYER_LABELS.map((p) => {
                const active = settings.prayers[p.key];
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      updateSettings({
                        prayers: { ...settings.prayers, [p.key]: !active },
                      })
                    }
                    className="flex flex-col items-center justify-center rounded-xl border py-2 text-[11px] font-bold transition-colors"
                    style={
                      active
                        ? { backgroundColor: NAVY, borderColor: NAVY, color: '#fff' }
                        : { backgroundColor: '#f9fafb', borderColor: '#e5e7eb', color: '#6b7280' }
                    }
                  >
                    {active ? (
                      <Bell size={15} strokeWidth={1.75} style={{ color: GOLD }} />
                    ) : (
                      <BellOff size={15} strokeWidth={1.75} style={{ color: '#9ca3af' }} />
                    )}
                    <span className="mt-1">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Suara & Volume Adzan */}
          <section className="border-t border-gray-100 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
                Suara &amp; Volume Adzan
              </p>
              {settings.soundId !== 'chime' && settings.soundId !== 'silent' && (
                <button
                  type="button"
                  disabled={cachingSound || soundCached}
                  onClick={() => void handleCacheSelectedSound()}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                  style={
                    soundCached
                      ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                      : { backgroundColor: '#EEF3F9', color: NAVY }
                  }
                >
                  {cachingSound ? (
                    <Loader2 size={12} strokeWidth={1.75} className="animate-spin" />
                  ) : soundCached ? (
                    <CheckCircle2 size={12} strokeWidth={1.75} />
                  ) : (
                    <Download size={12} strokeWidth={1.75} />
                  )}
                  {soundCached ? 'Tersimpan Offline' : 'Simpan Offline'}
                </button>
              )}
            </div>

            <div className="mt-2 space-y-1.5">
              {ADZAN_SOUNDS.map((sound) => {
                const selected = settings.soundId === sound.id;
                const isPreviewing =
                  adzanState.previewSoundId === sound.id &&
                  (adzanState.isPlaying || adzanState.isLoading);
                return (
                  <div
                    key={sound.id}
                    className="flex items-center gap-2 rounded-xl border px-3 py-2.5"
                    style={
                      selected
                        ? { borderColor: GOLD, backgroundColor: `${GOLD}14` }
                        : { borderColor: '#e5e7eb', backgroundColor: '#fff' }
                    }
                  >
                    <button
                      type="button"
                      onClick={() => updateSettings({ soundId: sound.id })}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                        style={{
                          borderColor: selected ? NAVY : '#9ca3af',
                          backgroundColor: selected ? NAVY : 'transparent',
                        }}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold" style={{ color: NAVY }}>
                          {sound.label}
                        </p>
                        <p className="truncate text-[10px] text-gray-500">{sound.desc}</p>
                      </div>
                    </button>
                    {sound.id !== 'silent' && (
                      <button
                        type="button"
                        aria-label={isPreviewing ? `Hentikan ${sound.label}` : `Putar ${sound.label}`}
                        onClick={() => void togglePreviewAdzanSound(sound.id, settings.volume)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: isPreviewing ? NAVY : '#f3f4f6',
                          color: isPreviewing ? GOLD : NAVY,
                        }}
                      >
                        {isPreviewing && adzanState.isLoading ? (
                          <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
                        ) : isPreviewing ? (
                          <Square size={13} strokeWidth={1.75} />
                        ) : (
                          <Play size={14} strokeWidth={1.75} />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-3 rounded-xl bg-gray-50 px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs font-bold" style={{ color: NAVY }}>
                <span>Volume Suara Adzan</span>
                <span>{Math.round(settings.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={settings.volume}
                onChange={(e) => {
                  const vol = Number(e.currentTarget.value);
                  setAdzanAudioVolumeLive(vol);
                  updateSettings({ volume: vol });
                }}
                className="mt-1.5 w-full"
                style={{ accentColor: GOLD }}
                aria-label="Volume suara adzan"
              />
            </div>
          </section>

          {/* 5. Metode Perhitungan & Koreksi */}
          <section className="border-t border-gray-100 pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
              Metode Hisab &amp; Koreksi Menit
            </p>
            <select
              value={settings.method}
              onChange={(e) =>
                updateSettings({ method: e.target.value as AdzanSettings['method'] })
              }
              aria-label="Metode perhitungan waktu sholat"
              className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-xs font-bold text-gray-800"
            >
              {CALCULATION_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.desc}
                </option>
              ))}
            </select>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-gray-200 p-2.5">
                <p className="text-[10px] font-bold uppercase text-gray-400">Madzhab Ashar</p>
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  {(['shafi', 'hanafi'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateSettings({ madhab: m })}
                      className="rounded-lg py-1.5 text-[11px] font-bold"
                      style={
                        settings.madhab === m
                          ? { backgroundColor: NAVY, color: '#fff' }
                          : { backgroundColor: '#f3f4f6', color: '#4b5563' }
                      }
                    >
                      {m === 'shafi' ? "Syafi'i" : 'Hanafi'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 p-2.5">
                <p className="text-[10px] font-bold uppercase text-gray-400">Koreksi Waktu</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Kurangi 1 menit"
                    onClick={() =>
                      updateSettings({
                        offsetMinutes: Math.max(-15, settings.offsetMinutes - 1),
                      })
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-100 text-sm font-bold text-gray-700"
                  >
                    −
                  </button>
                  <span className="text-xs font-black tabular-nums" style={{ color: NAVY }}>
                    {settings.offsetMinutes > 0
                      ? `+${settings.offsetMinutes}`
                      : settings.offsetMinutes}{' '}
                    mnt
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah 1 menit"
                    onClick={() =>
                      updateSettings({
                        offsetMinutes: Math.min(15, settings.offsetMinutes + 1),
                      })
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-100 text-sm font-bold text-gray-700"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 6. Tombol Uji Coba */}
          <section className="space-y-2 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={() => {
                sheet.close();
                window.setTimeout(() => triggerTestAdzan('dhuhr', true), 250);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black shadow-sm active:scale-[0.98]"
              style={{ backgroundColor: GOLD, color: NAVY }}
            >
              <Bell size={17} strokeWidth={1.75} />
              Tes Popup &amp; Suara Adzan Sekarang
            </button>
            <button
              type="button"
              onClick={() => {
                sheet.close();
                scheduleTestAdzan(5000, 'dhuhr');
                showToast(
                  'Tes Otomatis Dijadwalkan',
                  'Popup & suara adzan akan muncul otomatis dalam 5 detik.',
                  4500
                );
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-extrabold active:scale-[0.98]"
              style={{ borderColor: `${NAVY}30`, color: NAVY, backgroundColor: '#F8FAFC' }}
            >
              <Timer size={16} strokeWidth={1.75} />
              Simulasi Otomatis (Muncul 5 Detik Lagi)
            </button>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}
