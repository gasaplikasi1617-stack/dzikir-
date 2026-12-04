import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdzanPopupModal } from './components/AdzanPopupModal';
import { OwnerAuthProvider, useOwnerAuth } from './components/OwnerAuthProvider';
import { OfflineIndicator } from './components/PWAInstallSheet';
import { TilawahReminderModal } from './components/TilawahReminderModal';
import { ArahKiblatPage } from './pages/ArahKiblatPage';
import { DzikirIntroPage } from './pages/DzikirIntroPage';
import { DzikirMenuPage } from './pages/DzikirMenuPage';
import { DzikirVideoPage } from './pages/DzikirVideoPage';
import { JadwalSholatPage } from './pages/JadwalSholatPage';
import { MasjidTerdekatPage } from './pages/MasjidTerdekatPage';
import { OwnerAnalyticsPage } from './pages/OwnerAnalyticsPage';
import { QuranPage } from './pages/QuranPage';
import { QuranReaderPage } from './pages/QuranReaderPage';
import { TasbihPage } from './pages/TasbihPage';
import { TrackerDzikirPage } from './pages/TrackerDzikirPage';
import { startAdzanMonitor } from './utils/adzanNotifier';
import { startTilawahReminderMonitor } from './utils/quranStorage';
import { setupVisitDurationListeners, trackPageVisit } from './utils/visitorAnalytics';

function SilentVisitTracker() {
  const { pathname } = useLocation();
  const { isOwner } = useOwnerAuth();

  useEffect(() => {
    return setupVisitDurationListeners();
  }, []);

  useEffect(() => {
    void trackPageVisit(pathname, isOwner);
  }, [pathname, isOwner]);

  return null;
}

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    const stopMonitor = startAdzanMonitor();
    const stopTilawah = startTilawahReminderMonitor();
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      stopMonitor();
      stopTilawah();
    };
  }, []);

  return (
    <OwnerAuthProvider>
      <BrowserRouter>
        <SilentVisitTracker />
        <div className="relative mx-auto flex h-dvh max-w-[430px] flex-col overflow-hidden bg-gray-50 shadow-xl">
          {gmpQuotaExceeded && (
            <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-amber-950 underline hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}
          <OfflineIndicator />
          <AdzanPopupModal />
          <TilawahReminderModal />
          <Routes>
            <Route path="/" element={<TrackerDzikirPage />} />
            <Route path="/tracker/dzikir" element={<TrackerDzikirPage />} />
            <Route path="/app/tracker/dzikir" element={<TrackerDzikirPage />} />
            <Route path="/kalender" element={<TrackerDzikirPage initialTab={1} />} />
            <Route path="/jadwal-sholat" element={<JadwalSholatPage />} />
            <Route path="/kiblat" element={<ArahKiblatPage />} />
            <Route path="/masjid-terdekat" element={<MasjidTerdekatPage />} />
            <Route path="/alquran" element={<QuranPage />} />
            <Route path="/alquran/halaman/:pageNumber" element={<QuranReaderPage />} />
            <Route path="/alquran/:surahNumber" element={<QuranReaderPage />} />
            <Route path="/dzikir" element={<DzikirMenuPage />} />
            <Route path="/dzikir/pagi" element={<DzikirIntroPage variant="pagi" />} />
            <Route path="/dzikir/petang" element={<DzikirIntroPage variant="petang" />} />
            <Route path="/dzikir/pagi/video" element={<DzikirVideoPage variant="pagi" />} />
            <Route path="/dzikir/petang/video" element={<DzikirVideoPage variant="petang" />} />
            <Route path="/tasbih" element={<TasbihPage />} />
            <Route path="/owner" element={<OwnerAnalyticsPage />} />
            <Route path="/analisa-pengunjung" element={<OwnerAnalyticsPage />} />
            <Route path="*" element={<Navigate to="/tracker/dzikir" replace />} />
          </Routes>
        </div>
      </BrowserRouter>
    </OwnerAuthProvider>
  );
}
