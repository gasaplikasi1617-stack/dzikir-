import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { OfflineIndicator } from './components/PWAInstallSheet';
import { DzikirIntroPage } from './pages/DzikirIntroPage';
import { DzikirMenuPage } from './pages/DzikirMenuPage';
import { DzikirVideoPage } from './pages/DzikirVideoPage';
import { TasbihPage } from './pages/TasbihPage';
import { TrackerDzikirPage } from './pages/TrackerDzikirPage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="relative mx-auto flex h-dvh max-w-[430px] flex-col overflow-hidden bg-gray-50 shadow-xl">
        <OfflineIndicator />
        <Routes>
          <Route path="/" element={<TrackerDzikirPage />} />
          <Route path="/tracker/dzikir" element={<TrackerDzikirPage />} />
          <Route path="/app/tracker/dzikir" element={<TrackerDzikirPage />} />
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
