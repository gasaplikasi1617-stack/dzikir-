import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  fetchSurahList,
  JUZ_START_MAP,
  POPULAR_SURAHS,
  type SurahSummary,
} from '../utils/quranApi';
import {
  getBookmarks,
  getLastRead,
  getQuranReminderSettings,
  getTodayTilawahCount,
  removeBookmark,
  saveQuranReminderSettings,
  subscribeQuranState,
  triggerTestTilawahReminder,
  type QuranBookmark,
  type QuranLastRead,
  type QuranReminderSettings,
} from '../utils/quranStorage';

const TARGET_AYAH_PRESETS = [5, 10, 20, 50, 100];

export function QuranPage() {
  const navigate = useNavigate();
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [tab, setTab] = useState<'surah' | 'juz' | 'bookmark'>('surah');
  const [query, setQuery] = useState('');

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(() => getLastRead());
  const [bookmarks, setBookmarks] = useState<QuranBookmark[]>(() => getBookmarks());
  const [reminder, setReminder] = useState<QuranReminderSettings>(() =>
    getQuranReminderSettings()
  );
  const [todayCount, setTodayCount] = useState<number>(() => getTodayTilawahCount());
  const [reminderOpen, setReminderOpen] = useState(false);

  useEffect(() => {
    return subscribeQuranState(() => {
      setLastRead(getLastRead());
      setBookmarks(getBookmarks());
      setReminder(getQuranReminderSettings());
      setTodayCount(getTodayTilawahCount());
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchSurahList()
      .then((list) => {
        if (!cancelled) setSurahs(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat daftar surah.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.namaLatin.toLowerCase().includes(q) ||
        s.arti.toLowerCase().includes(q) ||
        String(s.nomor) === q ||
        s.nama.includes(query.trim())
    );
  }, [surahs, query]);

  const progressPct = Math.min(100, Math.round((todayCount / Math.max(1, reminder.targetAyahs)) * 100));

  return (
    <PageShell
      title="Al-Qur’an"
      bgClass="bg-gray-100"
      actions={
        <button
          type="button"
          onClick={() => {
            navigator.vibrate?.(8);
            setReminderOpen(true);
          }}
          aria-label="Pengingat Tilawah Al-Qur'an"
          title="Pengingat Tilawah"
          className="flex h-11 w-11 items-center justify-center text-white/95 active:bg-white/10"
        >
          <i
            className={reminder.enabled ? 'ri-notification-3-fill' : 'ri-notification-3-line'}
            style={{ fontSize: 20, color: reminder.enabled ? GOLD : '#FFFFFF' }}
          />
        </button>
      }
    >
      <div className="space-y-4 p-4 pb-24">
        {/* 1. Hero Card: Terakhir Dibaca + Target Harian */}
        <div
          className="rounded-2xl p-4 text-white shadow-sm"
          style={{
            background: `linear-gradient(135deg, #0F233D 0%, ${NAVY} 58%, #059669 100%)`,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-white/80">
                {lastRead ? 'Terakhir Dibaca' : 'Mulai Tilawah Hari Ini'}
              </p>
              {lastRead ? (
                <>
                  <p className="mt-1 truncate text-lg font-black leading-snug">
                    QS. {lastRead.surahName} · Ayat {lastRead.ayatNumber}
                  </p>
                  {lastRead.surahArabic && (
                    <p
                      className="mt-0.5 text-sm font-semibold opacity-90"
                      style={{ fontFamily: "'Amiri', serif", color: GOLD }}
                    >
                      {lastRead.surahArabic}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-base font-extrabold leading-snug text-balance">
                  Baca Al-Qur’an lengkap 30 Juz beserta terjemahan, murottal, dan tafsir.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(8);
                if (lastRead) {
                  navigate(`/alquran/${lastRead.surahNumber}?ayat=${lastRead.ayatNumber}`);
                } else {
                  navigate('/alquran/1');
                }
              }}
              className="shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold active:scale-95"
              style={{ backgroundColor: GOLD, color: NAVY }}
            >
              {lastRead ? 'Lanjut Baca →' : 'Mulai Baca →'}
            </button>
          </div>

          <div className="mt-3.5 border-t border-white/15 pt-3">
            <div className="flex items-center justify-between text-[11px] text-white/85">
              <span className="font-semibold tabular-nums">
                Progres hari ini: <b>{todayCount}</b> / {reminder.targetAyahs} ayat
              </span>
              <button
                type="button"
                onClick={() => setReminderOpen(true)}
                className="font-bold underline-offset-2 hover:underline"
                style={{ color: GOLD }}
              >
                {reminder.enabled ? `Pengingat ${reminder.time}` : 'Atur Pengingat'}
              </button>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: GOLD }}
              />
            </div>
          </div>
        </div>

        {/* 2. Segmented Tabs: Surah / Juz / Penanda */}
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm"
          role="tablist"
          aria-label="Navigasi Al-Qur'an"
        >
          {(
            [
              { id: 'surah', label: `Surah (${surahs.length || 114})` },
              { id: 'juz', label: 'Juz (30)' },
              { id: 'bookmark', label: `Bookmark (${bookmarks.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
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

        {/* 3. Tab Content */}
        {tab === 'surah' && (
          <div className="space-y-3">
            {/* Search Input */}
            <div className="relative">
              <i
                className="ri-search-line pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                style={{ fontSize: 17 }}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama surah, arti, atau nomor (mis. Al-Kahfi, 18)…"
                className="h-11 w-full rounded-xl bg-white pl-10 pr-4 text-xs font-medium text-gray-800 shadow-sm outline-none ring-1 ring-gray-200 focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>

            {/* Popular Sunnah Surah Shortcuts */}
            {!query.trim() && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {POPULAR_SURAHS.map((p) => (
                  <button
                    key={p.nomor}
                    type="button"
                    onClick={() => navigate(`/alquran/${p.nomor}`)}
                    className="flex shrink-0 flex-col items-start rounded-xl bg-white px-3 py-2 text-left shadow-sm active:scale-95"
                  >
                    <span className="whitespace-nowrap text-xs font-extrabold" style={{ color: NAVY }}>
                      {p.label}
                    </span>
                    <span className="whitespace-nowrap text-[10px] font-medium text-gray-500">
                      {p.note}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Surah List */}
            {loading && (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-8 text-xs font-semibold text-gray-500 shadow-sm">
                <i className="ri-loader-4-line animate-spin" style={{ fontSize: 18, color: NAVY }} />
                Memuat 114 surah Al-Qur’an…
              </div>
            )}

            {!loading && error && (
              <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
                <p className="text-xs font-bold text-amber-800">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className="mt-3 rounded-xl px-4 py-2 text-xs font-bold text-white active:scale-95"
                  style={{ backgroundColor: NAVY }}
                >
                  Muat Ulang
                </button>
              </div>
            )}

            {!loading && !error && filteredSurahs.length === 0 && (
              <div className="rounded-2xl bg-white p-6 text-center text-xs text-gray-500 shadow-sm">
                Surah “{query}” tidak ditemukan.
              </div>
            )}

            {!loading && !error && filteredSurahs.length > 0 && (
              <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
                {filteredSurahs.map((s) => (
                  <button
                    key={s.nomor}
                    type="button"
                    onClick={() => navigate(`/alquran/${s.nomor}`)}
                    className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-gray-50"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black tabular-nums"
                      style={{ backgroundColor: '#EEF3F9', color: NAVY }}
                    >
                      {s.nomor}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold" style={{ color: NAVY }}>
                        {s.namaLatin}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-gray-500">
                        {s.arti}
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{s.jumlahAyat} ayat</span>
                        <span aria-hidden="true"> · </span>
                        {s.tempatTurun}
                      </span>
                    </span>
                    <span
                      className="shrink-0 text-right text-lg font-bold"
                      style={{ fontFamily: "'Amiri', serif", color: NAVY }}
                    >
                      {s.nama}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'juz' && (
          <div className="grid grid-cols-2 gap-2.5">
            {JUZ_START_MAP.map((j) => (
              <button
                key={j.juz}
                type="button"
                onClick={() => navigate(`/alquran/${j.surah}?ayat=${j.ayat}`)}
                className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm active:scale-[0.98]"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black tabular-nums text-white"
                  style={{ backgroundColor: NAVY }}
                >
                  {j.juz}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold" style={{ color: NAVY }}>
                    Juz {j.juz}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-gray-500">{j.label}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'bookmark' && (
          <div className="space-y-2.5">
            {bookmarks.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
                <i className="ri-bookmark-line text-gray-300" style={{ fontSize: 32 }} />
                <p className="mt-2 text-xs font-bold" style={{ color: NAVY }}>
                  Belum ada ayat yang di-bookmark
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  Ketuk ikon penanda pada ayat saat membaca Al-Qur’an untuk menyimpannya di sini.
                </p>
              </div>
            ) : (
              bookmarks.map((b) => (
                <div
                  key={b.id}
                  className="overflow-hidden rounded-2xl bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/alquran/${b.surahNumber}?ayat=${b.ayatNumber}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                        QS. {b.surahName} · Ayat {b.ayatNumber}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus bookmark ${b.surahName} ayat ${b.ayatNumber}`}
                      onClick={() => {
                        navigator.vibrate?.(8);
                        removeBookmark(b.id);
                        showToast('Bookmark Dihapus', `${b.surahName} ayat ${b.ayatNumber} dihapus.`);
                      }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-400 active:bg-gray-100"
                    >
                      <i className="ri-delete-bin-6-line" style={{ fontSize: 17 }} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/alquran/${b.surahNumber}?ayat=${b.ayatNumber}`)}
                    className="mt-2 block w-full text-left"
                  >
                    <p
                      dir="rtl"
                      className="line-clamp-2 text-right text-lg leading-loose"
                      style={{ fontFamily: "'Amiri', serif", color: NAVY }}
                    >
                      {b.arabicSnippet}
                    </p>
                    {b.translationSnippet && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-gray-600">
                        {b.translationSnippet}
                      </p>
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {reminderOpen && (
        <TilawahReminderSheet
          initial={reminder}
          onClose={() => setReminderOpen(false)}
          onSaved={(next) => {
            setReminder(next);
            setReminderOpen(false);
          }}
        />
      )}

      <TrackerFab current="alquran" />
    </PageShell>
  );
}

function TilawahReminderSheet({
  initial,
  onClose,
  onSaved,
}: {
  initial: QuranReminderSettings;
  onClose: () => void;
  onSaved: (next: QuranReminderSettings) => void;
}) {
  const [draft, setDraft] = useState<QuranReminderSettings>(initial);

  const handleToggleBrowserNotif = async () => {
    const nextVal = !draft.browserNotification;
    if (nextVal && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore
        }
      }
    }
    setDraft((prev) => ({ ...prev, browserNotification: nextVal }));
  };

  const handleSave = async () => {
    navigator.vibrate?.(10);
    if (
      draft.enabled &&
      draft.browserNotification &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore
      }
    }
    saveQuranReminderSettings(draft);
    showToast(
      draft.enabled ? 'Pengingat Tilawah Aktif' : 'Pengingat Tilawah Disimpan',
      draft.enabled
        ? `Pengingat harian pukul ${draft.time} · Target ${draft.targetAyahs} ayat/hari.`
        : 'Pengaturan pengingat Al-Qur’an diperbarui.'
    );
    onSaved(draft);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] rounded-t-3xl bg-white p-5 pb-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold" style={{ color: NAVY }}>
              Pengingat Baca Al-Qur’an
            </h2>
            <p className="text-[11px] text-gray-500">
              Jadwal tilawah harian dan sunnah Surah Al-Kahfi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-gray-400"
          >
            <i className="ri-close-line" style={{ fontSize: 22 }} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          {/* Enable Reminder Toggle */}
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, enabled: !d.enabled }))}
            className="flex w-full items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-left"
          >
            <span>
              <span className="block text-xs font-extrabold" style={{ color: NAVY }}>
                Aktifkan Pengingat Harian
              </span>
              <span className="block text-[11px] text-gray-500">
                Popup pengingat muncul tepat saat jam tilawah
              </span>
            </span>
            <span
              className="flex h-6 w-11 items-center rounded-full p-0.5 transition-colors"
              style={{ backgroundColor: draft.enabled ? '#059669' : '#CBD5E1' }}
            >
              <span
                className="h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: draft.enabled ? 'translateX(20px)' : 'translateX(0px)' }}
              />
            </span>
          </button>

          {/* Time Picker */}
          <div className="flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3">
            <div>
              <p className="text-xs font-extrabold" style={{ color: NAVY }}>
                Waktu Pengingat
              </p>
              <p className="text-[11px] text-gray-500">Contoh: ba’da Maghrib atau Isya</p>
            </div>
            <input
              type="time"
              value={draft.time}
              onChange={(e) => setDraft((d) => ({ ...d, time: e.target.value || '20:00' }))}
              className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-extrabold tabular-nums outline-none"
              style={{ color: NAVY }}
            />
          </div>

          {/* Target Ayat Harian */}
          <div className="rounded-2xl bg-gray-50 px-4 py-3">
            <p className="text-xs font-extrabold" style={{ color: NAVY }}>
              Target Tilawah Harian (Ayat)
            </p>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {TARGET_AYAH_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, targetAyahs: n }))}
                  className="h-9 rounded-lg text-xs font-bold tabular-nums transition-colors"
                  style={
                    draft.targetAyahs === n
                      ? { backgroundColor: NAVY, color: '#FFFFFF' }
                      : { backgroundColor: '#FFFFFF', color: '#4B5563' }
                  }
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Friday Kahfi & Browser Notification */}
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, fridayKahfi: !d.fridayKahfi }))}
            className="flex w-full items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-left"
          >
            <span>
              <span className="block text-xs font-extrabold" style={{ color: NAVY }}>
                Pengingat Al-Kahfi (Hari Jumat)
              </span>
              <span className="block text-[11px] text-gray-500">
                Ingatkan baca QS. Al-Kahfi setiap hari Jumat
              </span>
            </span>
            <span
              className="flex h-6 w-11 items-center rounded-full p-0.5 transition-colors"
              style={{ backgroundColor: draft.fridayKahfi ? '#059669' : '#CBD5E1' }}
            >
              <span
                className="h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: draft.fridayKahfi ? 'translateX(20px)' : 'translateX(0px)' }}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleBrowserNotif()}
            className="flex w-full items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-left"
          >
            <span>
              <span className="block text-xs font-extrabold" style={{ color: NAVY }}>
                Notifikasi Perangkat
              </span>
              <span className="block text-[11px] text-gray-500">
                Tampilkan notifikasi sistem bila diizinkan browser
              </span>
            </span>
            <span
              className="flex h-6 w-11 items-center rounded-full p-0.5 transition-colors"
              style={{ backgroundColor: draft.browserNotification ? '#059669' : '#CBD5E1' }}
            >
              <span
                className="h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{
                  transform: draft.browserNotification ? 'translateX(20px)' : 'translateX(0px)',
                }}
              />
            </span>
          </button>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              triggerTestTilawahReminder();
            }}
            className="flex h-12 items-center justify-center rounded-xl bg-gray-100 px-4 text-xs font-bold text-gray-700 active:scale-[0.98]"
          >
            Uji Pengingat
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="flex h-12 flex-1 items-center justify-center rounded-xl text-sm font-extrabold text-white active:scale-[0.98]"
            style={{ backgroundColor: NAVY }}
          >
            Simpan Pengingat
          </button>
        </div>
      </div>
    </div>
  );
}
