import {
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Globe,
  Laptop,
  LayoutGrid,
  Loader2,
  Maximize2,
  MoreVertical,
  PlusSquare,
  Share2,
  Smartphone,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { showToast } from '../utils/dzikirStorage';
import { useSheetDrag } from '../utils/sheetDrag';

export function PWAInstallSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideTab, setGuideTab] = useState<'android' | 'ios'>(() => (isIOS ? 'ios' : 'android'));
  const [installing, setInstalling] = useState(false);
  const [installHint, setInstallHint] = useState<string | null>(null);
  const sheet = useSheetDrag(open, onClose);

  if (!open) return null;

  const handleInstallNow = async () => {
    navigator.vibrate?.(10);
    setInstalling(true);
    setInstallHint(null);
    try {
      const result = await install();
      if (result === 'accepted') {
        showToast('Alhamdulillah', 'Aplikasi Pengingat Dzikir sedang dipasang ke layar utama.', 2600);
        sheet.close();
      } else if (result === 'dismissed') {
        setInstallHint('Instalasi dibatalkan. Anda dapat menekan tombol ini lagi kapan saja.');
      } else if (result === 'unavailable') {
        if (isIOS) {
          setGuideTab('ios');
          const msg =
            'Di iPhone/iPad, ketuk ikon Bagikan (Share) di bawah Safari lalu pilih "Add to Home Screen".';
          setInstallHint(msg);
          showToast('Gunakan Safari (Share)', msg, 3400);
        } else {
          setGuideTab('android');
          const msg =
            'Pop-up otomatis belum tersedia di browser ini. Ketuk menu titik tiga (⋮) di kanan atas Chrome lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama".';
          setInstallHint(msg);
          showToast('Gunakan Menu Chrome (⋮)', 'Ketuk titik tiga kanan atas lalu pilih "Tambahkan ke layar utama".', 3200);
        }
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.origin);
      showToast('Link Disalin', 'Buka Google Chrome di Android lalu tempel link ini.', 2400);
    } catch {
      showToast('Info', window.location.origin, 2400);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/45`}
      />
      <div
        ref={sheet.panelRef}
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[88%] flex-col rounded-t-[24px] bg-white`}
        style={{ animationDuration: sheet.closing ? undefined : '420ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cursor-grab touch-none px-5 pt-3" {...sheet.dragHandlers}>
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
          <div className="mt-3 flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Ikon Aplikasi Pengingat Dzikir"
              className="h-14 w-14 shrink-0 rounded-2xl border border-gray-200 object-cover shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-base font-extrabold" style={{ color: NAVY }}>
                  Instal Pengingat Dzikir
                </p>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={
                    isInstalled
                      ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                      : isInstallable
                        ? { backgroundColor: `${GOLD}33`, color: '#9B7510' }
                        : { backgroundColor: '#EEF3F9', color: NAVY }
                  }
                >
                  {isInstalled ? 'Terinstal' : isInstallable ? 'Siap Instal' : 'PWA Android'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
                Pasang di layar utama HP tanpa Play Store · hemat memori &amp; siap offline
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup menu instal"
              onClick={sheet.close}
              className="p-1 text-gray-400 hover:text-gray-700"
            >
              <X size={21} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-7 pt-4">
          {isInstalled ? (
            <div className="rounded-2xl border border-green-200 bg-green-50 p-3.5 text-left">
              <p className="flex items-center gap-2 text-xs font-bold text-green-700">
                <CheckCircle2 size={16} strokeWidth={1.75} />
                Aplikasi sudah berjalan dalam mode terinstal (Standalone)
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-green-700/80">
                Anda sudah dapat membuka Pengingat Dzikir langsung dari layar utama perangkat Android maupun
                menggunakannya secara offline.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallNow()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black shadow-md transition-transform active:scale-[0.98] disabled:opacity-60"
                style={{ backgroundColor: GOLD, color: NAVY }}
              >
                {installing ? (
                  <Loader2 size={18} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <Download size={18} strokeWidth={1.75} />
                )}
                {installing ? 'Menyiapkan instalasi…' : 'Instal Aplikasi Sekarang'}
              </button>

              {installHint ? (
                <div
                  className="rounded-xl border p-3 text-left text-[11px] leading-relaxed"
                  style={{
                    borderColor: 'rgba(30,58,95,0.2)',
                    backgroundColor: '#EEF3F9',
                    color: NAVY,
                  }}
                >
                  {installHint}
                </div>
              ) : !isInstallable ? (
                <div
                  className="rounded-2xl p-3.5 text-white"
                  style={{ background: `linear-gradient(135deg, #2E5580, ${NAVY})` }}
                >
                  <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: GOLD }}>
                    <Smartphone size={15} strokeWidth={1.75} />
                    Cara Pasang Aplikasi di HP Android
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/80">
                    Ketuk tombol <b>Instal Aplikasi Sekarang</b> di atas, atau ikuti langkah menu browser di
                    bawah ini jika pop-up otomatis belum muncul.
                  </p>
                </div>
              ) : null}
            </div>
          )}

          {/* Device Guide Tabs */}
          <div className="mt-4 grid grid-cols-2 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setGuideTab('android')}
              className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors"
              style={
                guideTab === 'android'
                  ? { backgroundColor: NAVY, color: '#fff' }
                  : { color: '#4b5563' }
              }
            >
              <Smartphone size={15} strokeWidth={1.75} />
              Android (Chrome)
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('ios')}
              className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors"
              style={
                guideTab === 'ios' ? { backgroundColor: NAVY, color: '#fff' } : { color: '#4b5563' }
              }
            >
              <Laptop size={15} strokeWidth={1.75} />
              iPhone / iPad (Safari)
            </button>
          </div>

          {guideTab === 'android' ? (
            <div className="mt-3 space-y-2.5">
              {[
                {
                  num: 1,
                  Icon: Globe,
                  title: 'Buka di Browser Google Chrome',
                  desc: 'Pastikan halaman ini dibuka menggunakan aplikasi Google Chrome (atau Edge / Samsung Internet) di HP Android Anda.',
                },
                {
                  num: 2,
                  Icon: MoreVertical,
                  title: 'Ketuk Menu Titik Tiga (⋮) di Kanan Atas',
                  desc: 'Atau ketuk tombol "Instal Aplikasi Sekarang" di atas jika muncul otomatis di browser Anda.',
                },
                {
                  num: 3,
                  Icon: PlusSquare,
                  title: 'Pilih "Tambahkan ke layar utama" / "Instal aplikasi"',
                  desc: 'Pada pop-up konfirmasi yang muncul, ketuk tombol Instal atau Tambahkan.',
                },
                {
                  num: 4,
                  Icon: LayoutGrid,
                  title: 'Selesai — Buka dari Layar Utama',
                  desc: 'Ikon Pengingat Dzikir akan terpasang di beranda Android, terbuka layar penuh tanpa bar browser, dan bacaan tersimpan offline.',
                },
              ].map((step) => {
                const StepIcon = step.Icon;
                return (
                  <div
                    key={step.num}
                    className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black"
                      style={{ backgroundColor: NAVY, color: GOLD }}
                    >
                      {step.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: NAVY }}>
                        <StepIcon size={14} strokeWidth={1.75} style={{ color: '#9B7510' }} />
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">{step.desc}</p>
                    </div>
                  </div>
                );
              })}

              <div
                className="mt-2 rounded-xl border p-3"
                style={{
                  borderColor: 'rgba(232,185,48,0.38)',
                  backgroundColor: 'rgba(232,185,48,0.08)',
                }}
              >
                <p className="text-[11px] font-bold" style={{ color: '#9B7510' }}>
                  Dibuka dari WhatsApp / Telegram / Browser Bawaan?
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
                  Ketuk menu <b>⋮</b> lalu pilih <b>Buka di Chrome</b>, atau salin link aplikasi dan
                  buka di Google Chrome.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="mt-2 flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold shadow-sm active:scale-95"
                  style={{ color: NAVY, border: '1px solid rgba(30,58,95,0.2)' }}
                >
                  <Copy size={13} strokeWidth={1.75} />
                  Salin Link Aplikasi
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {[
                {
                  num: 1,
                  Icon: Compass,
                  title: 'Buka di Browser Safari',
                  desc: 'Instalasi PWA di iPhone & iPad hanya didukung melalui browser Safari.',
                },
                {
                  num: 2,
                  Icon: Share2,
                  title: 'Ketuk Ikon Bagikan (Share)',
                  desc: 'Ketuk ikon kotak dengan panah ke atas di bilah bawah Safari.',
                },
                {
                  num: 3,
                  Icon: PlusSquare,
                  title: 'Pilih "Add to Home Screen" / "Tambah ke Layar Utama"',
                  desc: 'Gulir daftar menu ke bawah, lalu ketuk Tambah di pojok kanan atas.',
                },
              ].map((step) => {
                const StepIcon = step.Icon;
                return (
                  <div
                    key={step.num}
                    className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black"
                      style={{ backgroundColor: NAVY, color: GOLD }}
                    >
                      {step.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: NAVY }}>
                        <StepIcon size={14} strokeWidth={1.75} style={{ color: '#9B7510' }} />
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Keunggulan PWA */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { Icon: Zap, label: 'Ringan & Cepat' },
              { Icon: WifiOff, label: 'Siap Offline' },
              { Icon: Maximize2, label: 'Layar Penuh' },
            ].map((feat) => {
              const FeatIcon = feat.Icon;
              return (
                <div key={feat.label} className="rounded-xl bg-gray-50 px-2 py-2.5">
                  <FeatIcon size={18} strokeWidth={1.75} className="mx-auto" style={{ color: GOLD }} />
                  <p className="mt-1 text-[10px] font-bold" style={{ color: NAVY }}>
                    {feat.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function PWAInstallButton({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { isInstallable, isInstalled } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onOpenMenu}
      aria-label="Instal aplikasi Android PWA"
      title="Instal Aplikasi Android"
      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-transform active:scale-95"
      style={
        isInstallable
          ? { backgroundColor: GOLD, color: NAVY }
          : { backgroundColor: 'rgba(255,255,255,0.14)', color: '#fff' }
      }
    >
      <Download size={14} strokeWidth={1.75} />
      <span>Instal</span>
    </button>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed left-1/2 z-[65] flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
      style={{
        top: 'calc(env(safe-area-inset-top, 0px) + 52px)',
        backgroundColor: '#B45309',
      }}
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      Mode Offline — Data tersimpan digunakan
    </div>
  );
}
