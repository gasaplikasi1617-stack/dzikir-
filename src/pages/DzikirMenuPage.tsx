import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { MisykatIcon } from '../components/Icons';
import { useOwnerAuth } from '../components/OwnerAuthProvider';
import { PageShell } from '../components/PageShell';
import { PWAInstallSheet } from '../components/PWAInstallSheet';
import { DZIKIR_PAGI, DZIKIR_PETANG, type DzikirItem } from '../data/dzikirData';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast, syncTodayDzikirProgress } from '../utils/dzikirStorage';
import {
  clampTargetCount,
  getCustomTargets,
  getCustomTargetsOverrideCount,
  resetAllCustomTargets,
  saveCustomTargets,
  subscribeDzikirTargets,
  type DzikirTargetKind,
} from '../utils/dzikirTargets';
import { useSheetDrag } from '../utils/sheetDrag';

export function DzikirMenuPage() {
  const navigate = useNavigate();
  const { isOwner } = useOwnerAuth();
  const [installOpen, setInstallOpen] = useState(false);
  const [targetConfigOpen, setTargetConfigOpen] = useState(false);
  const [overrideCount, setOverrideCount] = useState(() => getCustomTargetsOverrideCount());

  useEffect(() => {
    return subscribeDzikirTargets(() => setOverrideCount(getCustomTargetsOverrideCount()));
  }, []);

  const items = [
    {
      title: 'Dzikir Pagi',
      desc: `${DZIKIR_PAGI.length} bacaan • setelah Subuh hingga terbit matahari`,
      icon: 'ri-sun-line',
      to: '/dzikir/pagi',
      gradient: 'linear-gradient(135deg, #FFB300, #FF8F00)',
    },
    {
      title: 'Dzikir Petang',
      desc: `${DZIKIR_PETANG.length} bacaan • setelah Ashar hingga terbenam matahari`,
      icon: 'ri-moon-clear-line',
      to: '/dzikir/petang',
      gradient: 'linear-gradient(135deg, #2E5580, #1E3A5F)',
    },
    {
      title: 'Tasbih Digital',
      desc: 'Penghitung bebas • Subhanallah, istighfar, shalawat, dll.',
      icon: 'ri-donut-chart-line',
      to: '/tasbih',
      gradient: 'linear-gradient(135deg, #E8B930, #C99A18)',
    },
    {
      title: 'Baca Al-Qur’an',
      desc: '30 Juz lengkap, terjemahan Kemenag, murottal, bookmark & pengingat',
      icon: 'ri-book-open-line',
      to: '/alquran',
      gradient: 'linear-gradient(135deg, #059669, #0F233D)',
    },
    {
      title: 'Jadwal Sholat & Adzan',
      desc: 'Waktu sholat GPS, notifikasi popup adzan & pengaturan suara',
      icon: 'ri-ancient-pavilion-line',
      to: '/jadwal-sholat',
      gradient: 'linear-gradient(135deg, #1E3A5F, #0F233D)',
    },
    {
      title: 'Arah Kiblat',
      desc: 'Kompas arah kiblat akurat dari lokasi GPS & jarak ke Ka’bah',
      icon: 'ri-compass-3-line',
      to: '/kiblat',
      gradient: 'linear-gradient(135deg, #059669, #065F46)',
    },
    {
      title: 'Masjid Terdekat',
      desc: 'Temukan masjid sekitar di Google Maps lengkap dengan jarak & rute',
      icon: 'ri-mosque-line',
      to: '/masjid-terdekat',
      gradient: 'linear-gradient(135deg, #1D4ED8, #1E3A8A)',
    },
    {
      title: 'Kalender & Puasa Sunnah',
      desc: 'Jadwal Senin-Kamis, Ayyamul Bidh, Arafah, Asyura, Syawal & niat',
      icon: 'ri-calendar-2-line',
      to: '/kalender',
      gradient: 'linear-gradient(135deg, #0D9488, #115E59)',
    },
  ];

  return (
    <PageShell title="Dzikir" bgClass="bg-gray-50">
      <div className="space-y-4 p-5 pb-10">
        {items.slice(0, 2).map((item) => (
          <button
            key={item.title}
            type="button"
            onClick={() => navigate(item.to)}
            className="flex w-full items-center rounded-2xl p-5 text-left text-white shadow-md"
            style={{ background: item.gradient }}
          >
            <span className="rounded-xl bg-white/20 p-3">
              <MisykatIcon name={item.icon} size={28} />
            </span>
            <span className="ml-4 flex-1">
              <span className="block text-lg font-bold">{item.title}</span>
              <span className="block text-xs text-white/80">{item.desc}</span>
            </span>
            <i className="ri-arrow-right-s-line" style={{ fontSize: 24 }} />
          </button>
        ))}

        {/* Custom Dhikr Target Count Configuration Trigger */}
        <button
          type="button"
          onClick={() => {
            navigator.vibrate?.(8);
            setTargetConfigOpen(true);
          }}
          className="flex w-full items-center rounded-2xl border bg-white p-4 text-left shadow-sm active:scale-[0.99]"
          style={{ borderColor: 'rgba(30,58,95,0.16)' }}
        >
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${GOLD}26`, color: NAVY }}
          >
            <i className="ri-sliders-horizontal" style={{ fontSize: 22 }} />
          </span>
          <span className="ml-3.5 min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-sm font-extrabold" style={{ color: NAVY }}>
              Atur Target Hitungan Dzikir
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={
                  overrideCount > 0
                    ? { backgroundColor: `${GOLD}33`, color: '#92400E' }
                    : { backgroundColor: '#EEF3F9', color: NAVY }
                }
              >
                {overrideCount > 0 ? `${overrideCount} Kustom` : 'Default'}
              </span>
            </span>
            <span className="mt-0.5 block text-xs text-gray-500">
              Ubah &amp; simpan target jumlah bacaan tiap dzikir Pagi &amp; Petang
            </span>
          </span>
          <i className="ri-arrow-right-s-line text-gray-400" style={{ fontSize: 22 }} />
        </button>

        {items.slice(2).map((item) => (
          <button
            key={item.title}
            type="button"
            onClick={() => navigate(item.to)}
            className="flex w-full items-center rounded-2xl p-5 text-left text-white shadow-md"
            style={{ background: item.gradient }}
          >
            <span className="rounded-xl bg-white/20 p-3">
              <MisykatIcon name={item.icon} size={28} />
            </span>
            <span className="ml-4 flex-1">
              <span className="block text-lg font-bold">{item.title}</span>
              <span className="block text-xs text-white/80">{item.desc}</span>
            </span>
            <i className="ri-arrow-right-s-line" style={{ fontSize: 24 }} />
          </button>
        ))}

        <button
          type="button"
          onClick={() => setInstallOpen(true)}
          className="flex w-full items-center rounded-2xl border bg-white p-4 text-left shadow-sm active:scale-[0.99]"
          style={{ borderColor: 'rgba(30,58,95,0.14)' }}
        >
          <img
            src="/pwa-192x192.png"
            alt=""
            className="h-12 w-12 shrink-0 rounded-xl border border-gray-200 object-cover"
          />
          <span className="ml-3.5 flex-1">
            <span className="flex items-center gap-1.5 text-sm font-extrabold" style={{ color: NAVY }}>
              Instal Aplikasi Android (PWA)
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: `${GOLD}33`, color: '#9B7510' }}
              >
                Panduan
              </span>
            </span>
            <span className="mt-0.5 block text-xs text-gray-500">
              Cara pasang Pengingat Dzikir di layar utama Android &amp; akses offline
            </span>
          </span>
          <i className="ri-arrow-right-s-line text-gray-400" style={{ fontSize: 22 }} />
        </button>

        <div className="flex items-center justify-between px-1 pt-2 text-[11px] text-gray-400">
          <span>Pengingat Dzikir · RBQ PIS ROUDHOH</span>
          <button
            type="button"
            onClick={() => navigate('/owner')}
            className="flex min-h-[44px] items-center gap-1 px-2 font-semibold text-gray-500 transition-colors hover:text-gray-800"
          >
            <i
              className={isOwner ? 'ri-bar-chart-box-line' : 'ri-lock-2-line'}
              style={{ fontSize: 13 }}
            />
            <span className="whitespace-nowrap">
              {isOwner ? 'Analisa Owner' : 'Owner'}
            </span>
          </button>
        </div>
      </div>

      <PWAInstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
      {targetConfigOpen && (
        <DzikirTargetConfigSheet onClose={() => setTargetConfigOpen(false)} />
      )}
    </PageShell>
  );
}

function buildInitialDraft(): Record<string, number> {
  const stored = getCustomTargets();
  const draft: Record<string, number> = {};
  for (const item of DZIKIR_PAGI) {
    draft[item.id] = stored[item.id] ?? item.repeat;
  }
  for (const item of DZIKIR_PETANG) {
    draft[item.id] = stored[item.id] ?? item.repeat;
  }
  return draft;
}

function DzikirTargetConfigSheet({ onClose }: { onClose: () => void }) {
  const sheet = useSheetDrag(true, onClose);
  const [activeTab, setActiveTab] = useState<DzikirTargetKind>('pagi');
  const [draft, setDraft] = useState<Record<string, number>>(() => buildInitialDraft());
  const [searchQuery, setSearchQuery] = useState('');

  const list: DzikirItem[] = activeTab === 'pagi' ? DZIKIR_PAGI : DZIKIR_PETANG;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => !q || item.title.toLowerCase().includes(q));
  }, [list, searchQuery]);

  const modifiedInPagi = useMemo(
    () => DZIKIR_PAGI.filter((item) => (draft[item.id] ?? item.repeat) !== item.repeat).length,
    [draft]
  );
  const modifiedInPetang = useMemo(
    () => DZIKIR_PETANG.filter((item) => (draft[item.id] ?? item.repeat) !== item.repeat).length,
    [draft]
  );
  const totalModified = modifiedInPagi + modifiedInPetang;

  const updateItemTarget = (id: string, nextVal: number) => {
    setDraft((prev) => ({
      ...prev,
      [id]: clampTargetCount(nextVal),
    }));
  };

  const handleResetAll = () => {
    navigator.vibrate?.(10);
    const defaults: Record<string, number> = {};
    for (const item of DZIKIR_PAGI) defaults[item.id] = item.repeat;
    for (const item of DZIKIR_PETANG) defaults[item.id] = item.repeat;
    setDraft(defaults);
    resetAllCustomTargets();
    syncTodayDzikirProgress();
    showToast('Target Direset', 'Semua target bacaan kembali ke nilai default.', 2200);
  };

  const handleSave = () => {
    navigator.vibrate?.([20, 40, 20]);
    saveCustomTargets(draft);
    syncTodayDzikirProgress();
    showToast(
      'Target Dzikir Disimpan',
      totalModified > 0
        ? `${totalModified} bacaan menggunakan target kustom.`
        : 'Semua bacaan menggunakan target default.',
      2400
    );
    sheet.close();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 mx-auto max-w-[430px]" onClick={sheet.close}>
      <div
        className={`${sheet.closing ? 'sheet-backdrop-out' : 'sheet-backdrop'} absolute inset-0 bg-black/45`}
      />
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Atur Target Hitungan Dzikir"
        className={`${sheet.closing ? 'sheet-panel-out' : 'sheet-panel'} absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-[24px] bg-gray-50`}
        style={{ animationDuration: sheet.closing ? undefined : '360ms' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header & Drag Handle */}
        <div
          className="shrink-0 cursor-grab touch-none rounded-t-[24px] border-b border-gray-200 bg-white px-5 pb-3 pt-3"
          {...sheet.dragHandlers}
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
          <div className="mt-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-black" style={{ color: NAVY }}>
                Atur Target Hitungan Dzikir
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                Sesuaikan jumlah ulangan per bacaan (1–9999×).
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup pengaturan target"
              onClick={sheet.close}
              className="rounded-lg p-1.5 text-gray-400 active:bg-gray-100"
            >
              <i className="ri-close-line" style={{ fontSize: 22 }} />
            </button>
          </div>

          {/* Pagi / Petang Tabs */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('pagi')}
              className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition-colors"
              style={
                activeTab === 'pagi'
                  ? { backgroundColor: NAVY, color: '#fff' }
                  : { color: '#4b5563' }
              }
            >
              <i className="ri-sun-line" style={{ fontSize: 15 }} />
              Dzikir Pagi ({DZIKIR_PAGI.length})
              {modifiedInPagi > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px]"
                  style={{ backgroundColor: GOLD, color: NAVY }}
                >
                  {modifiedInPagi}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('petang')}
              className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition-colors"
              style={
                activeTab === 'petang'
                  ? { backgroundColor: NAVY, color: '#fff' }
                  : { color: '#4b5563' }
              }
            >
              <i className="ri-moon-clear-line" style={{ fontSize: 15 }} />
              Dzikir Petang ({DZIKIR_PETANG.length})
              {modifiedInPetang > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px]"
                  style={{ backgroundColor: GOLD, color: NAVY }}
                >
                  {modifiedInPetang}
                </span>
              )}
            </button>
          </div>

          {/* Search input */}
          <div className="relative mt-2.5">
            <i
              className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              style={{ fontSize: 15 }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama bacaan dzikir…"
              aria-label="Cari nama bacaan dzikir"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 pr-8 text-xs font-semibold text-gray-800 outline-none focus:border-[#1E3A5F]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400"
              >
                <i className="ri-close-circle-fill" style={{ fontSize: 16 }} />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Entry List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center text-xs text-gray-500 shadow-sm">
              Tidak ada bacaan yang cocok dengan &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filtered.map(({ item, idx }) => {
              const currentTarget = draft[item.id] ?? item.repeat;
              const isModified = currentTarget !== item.repeat;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border bg-white p-3 shadow-sm"
                  style={{
                    borderColor: isModified ? GOLD : 'rgba(30,58,95,0.1)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black"
                        style={
                          isModified
                            ? { backgroundColor: GOLD, color: NAVY }
                            : { backgroundColor: '#EEF3F9', color: NAVY }
                        }
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                          {item.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-gray-400">
                            Default: {item.repeat}×
                          </span>
                          {isModified && (
                            <span
                              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: `${GOLD}26`, color: '#92400E' }}
                            >
                              Kustom
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isModified && (
                      <button
                        type="button"
                        onClick={() => updateItemTarget(item.id, item.repeat)}
                        aria-label={`Kembalikan ${item.title} ke default ${item.repeat} kali`}
                        title="Kembalikan ke default"
                        className="flex h-7 items-center gap-1 rounded-lg bg-gray-100 px-2 text-[10px] font-bold text-gray-600 active:scale-95"
                      >
                        <i className="ri-restart-line" style={{ fontSize: 12 }} />
                        Default
                      </button>
                    )}
                  </div>

                  {/* Stepper + Quick Input */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
                    <div className="flex gap-1">
                      {[1, 3, 10, 33, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateItemTarget(item.id, preset)}
                          className="rounded-lg px-2 py-1 text-[10px] font-bold transition-colors active:scale-95"
                          style={
                            currentTarget === preset
                              ? { backgroundColor: NAVY, color: '#fff' }
                              : { backgroundColor: '#f3f4f6', color: '#4b5563' }
                          }
                        >
                          {preset}×
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={currentTarget <= 1}
                        onClick={() => updateItemTarget(item.id, currentTarget - 1)}
                        aria-label={`Kurangi target ${item.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm font-black text-gray-700 active:scale-95 disabled:opacity-35"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={currentTarget}
                        aria-label={`Target hitungan ${item.title}`}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (!Number.isNaN(parsed)) {
                            updateItemTarget(item.id, parsed);
                          }
                        }}
                        className="h-8 w-14 rounded-lg border border-gray-200 bg-white text-center text-xs font-black tabular-nums outline-none focus:border-[#1E3A5F]"
                        style={{ color: NAVY }}
                      />
                      <button
                        type="button"
                        disabled={currentTarget >= 9999}
                        onClick={() => updateItemTarget(item.id, currentTarget + 1)}
                        aria-label={`Tambah target ${item.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm font-black text-gray-700 active:scale-95 disabled:opacity-35"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div
          className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-gray-200 bg-white px-5 pt-3"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)' }}
        >
          <button
            type="button"
            onClick={handleResetAll}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white py-3 text-xs font-extrabold active:scale-[0.98]"
            style={{ color: NAVY }}
          >
            <i className="ri-refresh-line" style={{ fontSize: 15 }} />
            Reset Semua
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-black shadow-md active:scale-[0.98]"
            style={{ backgroundColor: GOLD, color: NAVY }}
          >
            <i className="ri-check-line" style={{ fontSize: 16 }} />
            Simpan Target
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
