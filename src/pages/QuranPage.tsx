import {
  AlarmClock,
  Bookmark,
  Clock,
  PlayCircle,
  RefreshCw,
  Search,
  Trash2,
  Users,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconQuran } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  fetchCommunityStats,
  getInitialCommunityStats,
  subscribeCommunityStats,
  type CommunityStats,
} from '../utils/misykatApi';
import { toDateKey } from '../utils/prayerAndHijri';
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

function formatLongestQuranDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  if (sec === 0) return 'Belum tercatat';
  if (sec < 60) return `${sec} detik`;
  const mins = Math.round(sec / 60);
  return `${mins} menit`;
}

export function QuranPage() {
  const navigate = useNavigate();
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [tab, setTab] = useState<'surah' | 'juz' | 'mushaf' | 'bookmark'>('surah');
  const [query, setQuery] = useState('');
  const [pageInput, setPageInput] = useState('1');

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(() => getLastRead());
  const [bookmarks, setBookmarks] = useState<QuranBookmark[]>(() => getBookmarks());
  const [reminder, setReminder] = useState<QuranReminderSettings>(() =>
    getQuranReminderSettings()
  );
  const [todayCount, setTodayCount] = useState<number>(() => getTodayTilawahCount());
  const [reminderOpen, setReminderOpen] = useState(false);
  const [community, setCommunity] = useState<CommunityStats>(() =>
    getInitialCommunityStats(toDateKey(new Date()))
  );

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
    const syncCommunity = () => {
      const key = toDateKey(new Date());
      void fetchCommunityStats(key).then((stats) => {
        if (!cancelled && stats) setCommunity(stats);
      });
    };

    syncCommunity();
    const unsub = subscribeCommunityStats((stats) => {
      if (!cancelled) setCommunity(stats);
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') syncCommunity();
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncCommunity();
    }, 15_000);

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      cancelled = true;
      unsub();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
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

  const progressPct = Math.min(
    100,
    Math.round((todayCount / Math.max(1, reminder.targetAyahs)) * 100)
  );

  const handleOpenMushafPage = (rawPage: string | number) => {
    const p = Number(rawPage);
    if (!Number.isInteger(p) || p < 1 || p > 604) {
      showToast('Masukkan nomor halaman Mushaf antara 1 sampai 604.');
      return;
    }
    navigator.vibrate?.(8);
    navigate(`/alquran/halaman/${p}`);
  };

  return (
    <PageShell
      title="Al-Qur’an"
      bgClass="bg-slate-50"
      actions={
        <button
          type="button"
          onClick={() => {
            navigator.vibrate?.(8);
            setReminderOpen(true);
          }}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white active:scale-95"
          aria-label="Pengingat Tilawah"
        >
          <AlarmClock
            size={16}
            strokeWidth={1.75}
            style={{ color: reminder.enabled ? GOLD : '#ffffff' }}
          />
          <span className="whitespace-nowrap">
            {reminder.enabled ? reminder.time : 'Pengingat'}
          </span>
        </button>
      }
    >
      <div className="px-4 pb-24 pt-3">
        {/* Hero: Terakhir Dibaca + Target Tilawah */}
        <div
          className="overflow-hidden rounded-2xl p-4 text-white shadow-sm"
          style={{ background: `linear-gradient(145deg, #10253F 0%, ${NAVY} 62%, #194A4E 100%)` }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-wide text-amber-200">
                Rasm Utsmani · Mushaf Madinah
              </p>
              {lastRead ? (
                <>
                  <h2 className="mt-1 truncate text-base font-bold text-white">
                    {lastRead.surahName} · Ayat {lastRead.ayatNumber}
                  </h2>
                  <p className="mt-0.5 text-xs text-white/75">
                    Lanjutkan tilawah terakhir Anda
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-1 text-base font-bold text-white">
                    Mulai Tilawah Hari Ini
                  </h2>
                  <p className="mt-0.5 text-xs text-white/75">
                    Teks terverifikasi dengan Murottal Follow Mode &amp; Tafsir Kemenag
                  </p>
                </>
              )}
            </div>

            {lastRead ? (
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(10);
                  navigate(`/alquran/${lastRead.surahNumber}?ayat=${lastRead.ayatNumber}`);
                }}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-slate-900 active:scale-95"
                style={{ backgroundColor: GOLD }}
              >
                <PlayCircle size={16} strokeWidth={1.75} />
                Lanjut
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/alquran/1')}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-slate-900 active:scale-95"
                style={{ backgroundColor: GOLD }}
              >
                Al-Fatihah
              </button>
            )}
          </div>

          <div className="mt-3.5 border-t border-white/15 pt-3">
            <div className="flex items-center justify-between text-xs text-white/85">
              <span>Progres Tilawah Hari Ini</span>
              <span className="font-bold tabular-nums text-amber-200">
                {todayCount} / {reminder.targetAyahs} ayat
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: progressPct >= 100 ? '#34D399' : GOLD,
                }}
              />
            </div>
          </div>
        </div>

        {/* Komunitas Tilawah Hari Ini */}
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              <Users size={12} strokeWidth={1.75} style={{ color: NAVY }} />
              Seluruh pengguna hari ini
            </p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#16A34A]">
              {community.quranActive > 0 && (
                <span
                  className="h-2 w-2 animate-pulse rounded-full"
                  style={{ backgroundColor: '#22C55E' }}
                />
              )}
              berlangsung
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <div
              className="rounded-xl px-3 py-2"
              style={{ backgroundColor: '#EEF3F9', color: NAVY }}
            >
              <p className="flex items-center gap-1.5 text-lg font-black leading-tight tabular-nums">
                {community.quranActive > 0 && (
                  <span
                    className="h-2 w-2 animate-pulse rounded-full"
                    style={{ backgroundColor: '#22C55E' }}
                  />
                )}
                {community.quranActive.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] font-medium text-slate-600">sedang membaca</p>
            </div>

            <div
              className="rounded-xl px-3 py-2"
              style={{ backgroundColor: '#F7F8FA', color: NAVY }}
            >
              <p className="text-lg font-black leading-tight tabular-nums">
                {community.quranDone.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] font-medium text-slate-600">sudah membaca</p>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Clock size={12} strokeWidth={1.75} style={{ color: NAVY }} />
              Baca Al-Qur’an terlama hari ini
            </span>
            <span className="font-bold tabular-nums" style={{ color: NAVY }}>
              {formatLongestQuranDuration(community.quranMaxSec)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(8);
              navigate(
                lastRead ? `/alquran/${lastRead.surahNumber}?ayat=${lastRead.ayatNumber}` : '/alquran/1'
              );
            }}
            className="mt-2.5 flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: `${GOLD}20`,
              border: `1px solid ${GOLD}55`,
            }}
          >
            <span className="flex min-w-0 items-center gap-2">
              <IconQuran size={18} strokeWidth={1.65} style={{ color: NAVY }} className="shrink-0" />
              <span className="text-xs font-bold leading-snug" style={{ color: NAVY }}>
                Sekarang giliran Anda membaca Al-Qur’an
              </span>
            </span>
            <span
              className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-900"
              style={{ backgroundColor: GOLD }}
            >
              {lastRead ? 'Lanjut' : 'Mulai'}
            </span>
          </button>
        </div>

        {/* Pilihan Surah Populer */}
        <div className="mt-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {POPULAR_SURAHS.map((p) => (
              <button
                key={p.nomor}
                type="button"
                onClick={() => {
                  navigator.vibrate?.(6);
                  navigate(`/alquran/${p.nomor}`);
                }}
                className="flex min-h-[44px] shrink-0 flex-col justify-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-left transition-colors active:scale-[0.98]"
              >
                <span className="whitespace-nowrap text-xs font-bold text-slate-800">
                  {p.label}
                </span>
                <span className="whitespace-nowrap text-[11px] text-slate-500">{p.note}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Pencarian */}
        <div className="relative mt-3">
          <Search
            size={17}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (tab !== 'surah' && e.target.value.trim()) setTab('surah');
            }}
            placeholder="Cari surah, arti, atau nomor (1–114)..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-slate-400"
            >
              <XCircle size={17} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Segmented Control Tabs */}
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-200/75 p-1">
          {(
            [
              { id: 'surah', label: 'Surah' },
              { id: 'juz', label: 'Juz' },
              { id: 'mushaf', label: '604 Hal' },
              { id: 'bookmark', label: `Simpan (${bookmarks.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigator.vibrate?.(6);
                  setTab(item.id);
                }}
                className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#1E3A5F] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Daftar 114 Surah */}
        {tab === 'surah' && (
          <div className="mt-3">
            {loading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex h-[68px] animate-pulse items-center justify-between rounded-2xl border border-slate-200/70 bg-white px-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-lg bg-slate-200" />
                      <div>
                        <div className="h-3.5 w-28 rounded bg-slate-200" />
                        <div className="mt-2 h-2.5 w-40 rounded bg-slate-100" />
                      </div>
                    </div>
                    <div className="h-5 w-14 rounded bg-slate-200" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-red-200 bg-white p-6 text-center">
                <WifiOff size={28} strokeWidth={1.75} className="mx-auto text-red-500" />
                <p className="mt-2 text-sm font-semibold text-slate-800">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
                  style={{ backgroundColor: NAVY }}
                >
                  <RefreshCw size={15} strokeWidth={1.75} />
                  Muat Ulang
                </button>
              </div>
            ) : filteredSurahs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
                <p className="text-sm font-medium text-slate-600">
                  Surah “{query}” tidak ditemukan.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white divide-y divide-slate-100">
                {filteredSurahs.map((s) => (
                  <button
                    key={s.nomor}
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(6);
                      navigate(`/alquran/${s.nomor}`);
                    }}
                    className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold tabular-nums text-[#1E3A5F]">
                      {s.nomor}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">{s.namaLatin}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="truncate">{s.arti}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{s.jumlahAyat} ayat</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.tempatTurun}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Hal. {s.pages?.[0] ?? 1}
                        </span>
                      </div>
                    </div>

                    <span
                      dir="rtl"
                      className="shrink-0 text-xl font-bold text-[#1E3A5F]"
                      style={{ fontFamily: "'Scheherazade New', 'Amiri', serif" }}
                    >
                      {s.nama}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Juz 1–30 */}
        {tab === 'juz' && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white divide-y divide-slate-100">
            {JUZ_START_MAP.map((j) => (
              <div
                key={j.juz}
                className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(6);
                    navigate(`/alquran/${j.surah}?ayat=${j.ayat}`);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold tabular-nums text-[#1E3A5F]">
                    {j.juz}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">Juz {j.juz}</p>
                    <p className="truncate text-xs text-slate-500">
                      Mulai {j.label} · Hal. {j.page}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMushafPage(j.page)}
                  className="min-h-[40px] shrink-0 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#1E3A5F] active:scale-95"
                >
                  Mushaf
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Tab 3: Mushaf Madinah 15 Baris (604 Halaman) */}
        {tab === 'mushaf' && (
          <div className="mt-3 space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900">
                Buka Halaman Mushaf Madinah
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Tampilan 15 baris standar Mushaf Madinah (604 halaman) dengan teks Rasm Utsmani per
                kata dan Murottal per ayat.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleOpenMushafPage(pageInput);
                }}
                className="mt-3 flex items-center gap-2"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  placeholder="1 – 604"
                  className="h-11 flex-1 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white active:scale-95"
                  style={{ backgroundColor: NAVY }}
                >
                  Buka Halaman
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold text-slate-700">Lompat Cepat Awal Juz (Hal. 1–604)</p>
              <div className="mt-2.5 grid grid-cols-5 gap-2">
                {JUZ_START_MAP.map((j) => (
                  <button
                    key={j.juz}
                    type="button"
                    onClick={() => handleOpenMushafPage(j.page)}
                    className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-1 text-center transition-colors hover:border-[#1E3A5F] active:scale-95"
                  >
                    <span className="text-[11px] font-bold text-[#1E3A5F]">J{j.juz}</span>
                    <span className="text-[10px] tabular-nums text-slate-500">h.{j.page}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Ayat Tersimpan */}
        {tab === 'bookmark' && (
          <div className="mt-3">
            {bookmarks.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
                <Bookmark size={30} strokeWidth={1.5} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-800">Belum ada ayat tersimpan</p>
                <p className="mt-1 text-xs text-slate-500">
                  Ketuk ikon simpan pada ayat mana saja saat membaca Al-Qur’an.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/alquran/${b.surahNumber}?ayat=${b.ayatNumber}`)}
                        className="min-h-[44px] flex-1 text-left text-sm font-bold text-[#1E3A5F]"
                      >
                        QS. {b.surahName} · Ayat {b.ayatNumber}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeBookmark(b.id);
                          showToast('Penanda ayat dihapus');
                        }}
                        aria-label="Hapus penanda"
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/alquran/${b.surahNumber}?ayat=${b.ayatNumber}`)}
                      className="mt-1 block w-full text-left"
                    >
                      <p
                        dir="rtl"
                        className="text-right text-lg leading-loose text-slate-900"
                        style={{ fontFamily: "'Scheherazade New', 'Amiri', serif" }}
                      >
                        {b.arabicSnippet}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {b.translationSnippet}
                      </p>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Pengingat Tilawah Harian */}
      {reminderOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
          onClick={() => setReminderOpen(false)}
        >
          <div
            className="sheet-panel w-full max-w-[430px] rounded-t-3xl bg-white px-5 pb-7 pt-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Pengingat Tilawah Harian</h3>
              <button
                type="button"
                onClick={() => setReminderOpen(false)}
                aria-label="Tutup"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500"
              >
                <X size={21} strokeWidth={1.75} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <label className="flex min-h-[48px] items-center justify-between rounded-2xl border border-slate-200 px-4 py-2.5">
                <div>
                  <p className="text-sm font-bold text-slate-800">Aktifkan Pengingat</p>
                  <p className="text-xs text-slate-500">Notifikasi &amp; pengingat tilawah harian</p>
                </div>
                <input
                  type="checkbox"
                  checked={reminder.enabled}
                  onChange={(e) =>
                    saveQuranReminderSettings({ ...reminder, enabled: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#1E3A5F]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Jam Pengingat
                  </label>
                  <input
                    type="time"
                    value={reminder.time}
                    onChange={(e) =>
                      saveQuranReminderSettings({ ...reminder, time: e.target.value })
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Target Ayat / Hari
                  </label>
                  <select
                    value={reminder.targetAyahs}
                    onChange={(e) =>
                      saveQuranReminderSettings({
                        ...reminder,
                        targetAyahs: Number(e.target.value),
                      })
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                  >
                    {TARGET_AYAH_PRESETS.map((n) => (
                      <option key={n} value={n}>
                        {n} ayat
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex min-h-[48px] items-center justify-between rounded-2xl border border-slate-200 px-4 py-2.5">
                <div>
                  <p className="text-sm font-bold text-slate-800">Pengingat Al-Kahfi Jumat</p>
                  <p className="text-xs text-slate-500">Setiap hari Jumat pukul 09:00</p>
                </div>
                <input
                  type="checkbox"
                  checked={reminder.fridayKahfi}
                  onChange={(e) =>
                    saveQuranReminderSettings({ ...reminder, fridayKahfi: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#1E3A5F]"
                />
              </label>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setReminderOpen(false);
                    triggerTestTilawahReminder();
                  }}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 active:scale-[0.98]"
                >
                  Uji Pengingat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReminderOpen(false);
                    showToast('Pengaturan pengingat tilawah disimpan');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl text-xs font-bold text-white active:scale-[0.98]"
                  style={{ backgroundColor: NAVY }}
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <TrackerFab />
    </PageShell>
  );
}
