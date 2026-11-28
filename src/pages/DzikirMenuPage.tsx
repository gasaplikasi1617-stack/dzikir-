import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MisykatIcon } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { PWAInstallSheet } from '../components/PWAInstallSheet';
import { DZIKIR_PAGI, DZIKIR_PETANG } from '../data/dzikirData';
import { GOLD, NAVY } from '../data/dzikirMeta';

export function DzikirMenuPage() {
  const navigate = useNavigate();
  const [installOpen, setInstallOpen] = useState(false);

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
      <div className="space-y-4 p-5">
        {items.map((item) => (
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
      </div>

      <PWAInstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </PageShell>
  );
}
