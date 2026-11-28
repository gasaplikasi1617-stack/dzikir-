import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdzanPopupModal } from './components/AdzanPopupModal';
import { OfflineIndicator } from './components/PWAInstallSheet';
import { ArahKiblatPage } from './pages/ArahKiblatPage';
import { DzikirIntroPage } from './pages/DzikirIntroPage';
import { DzikirMenuPage } from './pages/DzikirMenuPage';
import { DzikirVideoPage } from './pages/DzikirVideoPage';
import { JadwalSholatPage } from './pages/JadwalSholatPage';
import { MasjidTerdekatPage } from './pages/MasjidTerdekatPage';
import { TasbihPage } from './pages/TasbihPage';
import { TrackerDzikirPage } from './pages/TrackerDzikirPage';
import { startAdzanMonitor } from './utils/adzanNotifier';

export default function App() {
  useEffect(() => {
    return startAdzanMonitor();
  }, []);

  return (
    <BrowserRouter>
      <div className="relative mx-auto flex h-dvh max-w-[430px] flex-col overflow-hidden bg-gray-50 shadow-xl">
        <OfflineIndicator />
        <AdzanPopupModal />
        <Routes>
          <Route path="/" element={<TrackerDzikirPage />} />
          <Route path="/tracker/dzikir" element={<TrackerDzikirPage />} />
          <Route path="/app/tracker/dzikir" element={<TrackerDzikirPage />} />
          <Route path="/kalender" element={<TrackerDzikirPage initialTab={1} />} />
          <Route path="/jadwal-sholat" element={<JadwalSholatPage />} />
          <Route path="/kiblat" element={<ArahKiblatPage />} />
          <Route path="/masjid-terdekat" element={<MasjidTerdekatPage />} />
          <Route path="/dzikir" element={<DzikirMenuPage />} />
          <Route path="/dzikir/pagi" element={<DzikirIntroPage variant="pagi" />} />
          <Route path="/dzikir/petang" element={<DzikirIntroPage variant="petang" />} />
          <Route path="/dzikir/pagi/video" element={<DzikirVideoPage variant="pagi" />} />
          <Route path="/dzikir/petang/video" element={<DzikirVideoPage variant="petang" />} />
          <Route path="/tasbih" element={<TasbihPage />} />
          <Route path="*" element={<Navigate to="/tracker/dzikir" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
