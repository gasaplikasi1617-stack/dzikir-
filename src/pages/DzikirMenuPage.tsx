import { useNavigate } from 'react-router-dom';
import { MisykatIcon } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { DZIKIR_PAGI, DZIKIR_PETANG } from '../data/dzikirData';

export function DzikirMenuPage() {
  const navigate = useNavigate();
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
      </div>
    </PageShell>
  );
}
