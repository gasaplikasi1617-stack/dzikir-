import L from 'leaflet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  INDONESIAN_CITIES,
  detectGpsLocation,
  getStoredLocation,
  saveLocation,
  subscribeLocationChange,
  type UserLocation,
} from '../utils/prayerAndHijri';
import { formatDistanceMeters } from '../utils/qibla';

interface MosqueItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  category: 'masjid' | 'musholla';
}

interface ActiveRouteInfo {
  mosqueId: string;
  mosqueName: string;
  distanceMeters: number;
  durationText: string;
  travelMode: 'walking' | 'driving';
  source: 'osrm' | 'direct';
}

const RADIUS_OPTIONS = [
  { value: 1000, label: '1 km' },
  { value: 3000, label: '3 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
];

function formatDurationSeconds(sec: number): string {
  const totalMin = Math.max(1, Math.round(sec / 60));
  if (totalMin < 60) return `${totalMin} mnt`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createUserDivIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [54, 40],
    iconAnchor: [27, 32],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <span style="background:${NAVY};color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;box-shadow:0 2px 6px rgba(0,0,0,0.28);white-space:nowrap;">Anda</span>
        <span style="margin-top:2px;width:14px;height:14px;border-radius:999px;background:${GOLD};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.32);"></span>
      </div>
    `,
  });
}

function createMosqueDivIcon(selected: boolean, category: 'masjid' | 'musholla'): L.DivIcon {
  const bg = selected ? GOLD : category === 'musholla' ? '#0D9488' : '#059669';
  const fg = selected ? NAVY : '#FFFFFF';
  const size = selected ? 36 : 30;
  const scale = selected ? 'box-shadow:0 4px 12px rgba(0,0,0,0.35);' : 'box-shadow:0 2px 8px rgba(0,0,0,0.25);';
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `
      <div style="width:${size}px;height:${size}px;border-radius:999px;background:${bg};color:${fg};border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;${scale}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2.5v2" />
          <path d="M8 10a4 4 0 0 1 8 0" />
          <path d="M4 21v-8h16v8" />
          <path d="M2 21h20" />
          <path d="M10 21v-4a2 2 0 0 1 4 0v4" />
        </svg>
      </div>
    `,
  });
}

export function MasjidTerdekatPage() {
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [locating, setLocating] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [radius, setRadius] = useState<number>(3000);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'masjid' | 'musholla'>('all');
  const [travelMode, setTravelMode] = useState<'walking' | 'driving'>('walking');

  const [mosques, setMosques] = useState<MosqueItem[]>([]);
  const [searching, setSearching] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeTarget, setRouteTarget] = useState<MosqueItem | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeInfo, setRouteInfo] = useState<ActiveRouteInfo | null>(null);
  const [routing, setRouting] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const mosqueLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Record<string, L.Marker>>({});

  useEffect(() => {
    return subscribeLocationChange(() => setLocation(getStoredLocation()));
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [location.lat, location.lng],
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);

    mosqueLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      mosqueLayerRef.current = null;
      routeLayerRef.current = null;
      markerMapRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update user marker when location changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([location.lat, location.lng]);
    } else {
      userMarkerRef.current = L.marker([location.lat, location.lng], {
        icon: createUserDivIcon(),
        zIndexOffset: 500,
      }).addTo(map);
    }
    userMarkerRef.current.bindPopup(`<b>Lokasi Anda</b><br/>${escapeHtml(location.name)}`);
    map.setView([location.lat, location.lng], 15, { animate: true });
  }, [location.lat, location.lng, location.name]);

  // Fetch nearby mosques from keyless server proxy
  useEffect(() => {
    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);

    fetch(
      `/api/nearby-mosques?lat=${encodeURIComponent(location.lat)}&lng=${encodeURIComponent(
        location.lng
      )}&radius=${encodeURIComponent(radius)}`,
      { signal: controller.signal }
    )
      .then(async (res) => {
        if (!res.ok) throw new Error('HTTP error');
        return (await res.json()) as { mosques?: MosqueItem[]; error?: string };
      })
      .then((data) => {
        const list = Array.isArray(data.mosques) ? data.mosques : [];
        setMosques(list);
        if (data.error && list.length === 0) setSearchError(data.error);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMosques([]);
        setSearchError('Gagal memuat daftar masjid sekitar. Coba segarkan kembali.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });

    return () => controller.abort();
  }, [location.lat, location.lng, radius]);

  const filteredMosques = useMemo(() => {
    if (categoryFilter === 'all') return mosques;
    return mosques.filter((m) => m.category === categoryFilter);
  }, [mosques, categoryFilter]);

  // Sync mosque pins onto Leaflet layer
  useEffect(() => {
    const map = mapRef.current;
    const layer = mosqueLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current = {};

    filteredMosques.forEach((m) => {
      const marker = L.marker([m.lat, m.lng], {
        icon: createMosqueDivIcon(m.id === selectedId, m.category),
        zIndexOffset: m.id === selectedId ? 400 : 100,
      });

      marker.bindPopup(
        `<div style="min-width:160px;">
          <div style="font-weight:800;color:${NAVY};font-size:12px;">${escapeHtml(m.name)}</div>
          <div style="color:#4b5563;font-size:11px;margin-top:2px;">${escapeHtml(m.address)}</div>
          <div style="color:#059669;font-weight:700;font-size:11px;margin-top:4px;">Jarak: ${formatDistanceMeters(
            m.distanceMeters
          )}</div>
        </div>`
      );

      marker.on('click', () => {
        setSelectedId(m.id);
      });

      marker.addTo(layer);
      markerMapRef.current[m.id] = marker;
    });

    if (!routeTarget && filteredMosques.length > 0) {
      const bounds = L.latLngBounds([[location.lat, location.lng]]);
      filteredMosques.slice(0, 6).forEach((m) => bounds.extend([m.lat, m.lng]));
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 16 });
    }
  }, [filteredMosques, selectedId, routeTarget, location.lat, location.lng]);

  // Open popup when selected from list
  useEffect(() => {
    if (!selectedId) return;
    const marker = markerMapRef.current[selectedId];
    if (marker) {
      marker.openPopup();
    }
  }, [selectedId]);

  // Compute route via keyless OSRM endpoint when routeTarget or travelMode changes
  useEffect(() => {
    if (!routeTarget) {
      setRouteCoords([]);
      setRouteInfo(null);
      return;
    }

    const controller = new AbortController();
    setRouting(true);

    fetch(
      `/api/route?fromLat=${encodeURIComponent(location.lat)}&fromLng=${encodeURIComponent(
        location.lng
      )}&toLat=${encodeURIComponent(routeTarget.lat)}&toLng=${encodeURIComponent(
        routeTarget.lng
      )}&mode=${travelMode}`,
      { signal: controller.signal }
    )
      .then(async (res) => {
        if (!res.ok) throw new Error('Route failed');
        return (await res.json()) as {
          coordinates?: Array<[number, number]>;
          distanceMeters?: number;
          durationSeconds?: number;
          source?: 'osrm' | 'direct';
        };
      })
      .then((data) => {
        const coords = Array.isArray(data.coordinates) ? data.coordinates : [];
        setRouteCoords(coords);
        setRouteInfo({
          mosqueId: routeTarget.id,
          mosqueName: routeTarget.name,
          distanceMeters: data.distanceMeters ?? routeTarget.distanceMeters,
          durationText: formatDurationSeconds(data.durationSeconds ?? 120),
          travelMode,
          source: data.source ?? 'direct',
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setRouteCoords([
          [location.lat, location.lng],
          [routeTarget.lat, routeTarget.lng],
        ]);
        setRouteInfo(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRouting(false);
      });

    return () => controller.abort();
  }, [routeTarget, travelMode, location.lat, location.lng]);

  // Render route polyline on map
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (routeCoords.length < 2) return;

    const poly = L.polyline(routeCoords, {
      color: '#059669',
      weight: 5,
      opacity: 0.9,
      dashArray: routeInfo?.source === 'direct' ? '8, 8' : undefined,
    }).addTo(layer);

    map.fitBounds(poly.getBounds(), { padding: [36, 36] });
  }, [routeCoords, routeInfo?.source]);

  const handleRecenter = useCallback(() => {
    navigator.vibrate?.(8);
    mapRef.current?.setView([location.lat, location.lng], 15, { animate: true });
  }, [location.lat, location.lng]);

  const handleGpsRefresh = async () => {
    navigator.vibrate?.(10);
    setLocating(true);
    try {
      const next = await detectGpsLocation();
      setLocation(next);
      setRouteTarget(null);
      setSelectedId(null);
      showToast('Lokasi GPS Diperbarui', `Mencari masjid di sekitar ${next.name}.`, 2400);
    } catch {
      showToast(
        'Akses GPS Gagal',
        'Aktifkan izin lokasi di browser atau pilih kota secara manual.',
        2600
      );
    } finally {
      setLocating(false);
    }
  };

  const handleSelectCity = (city: UserLocation) => {
    navigator.vibrate?.(8);
    saveLocation({ ...city, source: 'city', updatedAt: Date.now() });
    setShowCityPicker(false);
    setRouteTarget(null);
    setSelectedId(null);
    showToast('Lokasi Diperbarui', `Mencari masjid sekitar ${city.name}.`, 1800);
  };

  return (
    <PageShell
      title="Masjid Terdekat"
      bgClass="bg-gray-100"
      actions={
        <button
          type="button"
          disabled={locating}
          onClick={() => void handleGpsRefresh()}
          aria-label="Perbarui lokasi GPS"
          title="Perbarui lokasi GPS"
          className="p-2 text-white/90 active:bg-white/10 disabled:opacity-60"
        >
          <i
            className={locating ? 'ri-loader-4-line animate-spin' : 'ri-crosshair-2-line'}
            style={{ fontSize: 19, color: GOLD }}
          />
        </button>
      }
    >
      <div className="space-y-3.5 p-4 pb-24">
        {/* Location Bar */}
        <div className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${NAVY}12` }}
            >
              <i className="ri-map-pin-2-fill" style={{ fontSize: 20, color: NAVY }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                  {location.name}
                </p>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={
                    location.source === 'gps'
                      ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                      : { backgroundColor: '#EEF3F9', color: NAVY }
                  }
                >
                  {location.source === 'gps' ? 'GPS' : 'Manual'}
                </span>
              </div>
              <p className="truncate text-[11px] tabular-nums text-gray-500">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCityPicker((v) => !v)}
              className="shrink-0 rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs font-bold active:scale-95"
              style={{ color: NAVY }}
            >
              Kota
            </button>
            <button
              type="button"
              disabled={locating}
              onClick={() => void handleGpsRefresh()}
              className="flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
              style={{ backgroundColor: NAVY }}
            >
              <i
                className={locating ? 'ri-loader-4-line animate-spin' : 'ri-crosshair-2-line'}
                style={{ fontSize: 14, color: GOLD }}
              />
              <span>{locating ? 'GPS…' : 'GPS'}</span>
            </button>
          </div>

          {showCityPicker && (
            <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-gray-100 pt-3">
              {INDONESIAN_CITIES.map((city) => {
                const selected = city.name === location.name && location.source !== 'gps';
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => handleSelectCity(city)}
                    className="truncate rounded-xl px-2 py-2 text-xs font-bold active:scale-95"
                    style={
                      selected
                        ? { backgroundColor: NAVY, color: '#fff' }
                        : { backgroundColor: '#f3f4f6', color: '#374151' }
                    }
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Radius & Travel Mode Filter Row */}
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white p-2 shadow-sm">
          <div className="flex flex-1 gap-1">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  navigator.vibrate?.(8);
                  setRadius(opt.value);
                }}
                className="flex-1 rounded-xl py-2 text-[11px] font-bold transition-colors"
                style={
                  radius === opt.value
                    ? { backgroundColor: NAVY, color: '#fff' }
                    : { backgroundColor: '#f3f4f6', color: '#4b5563' }
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 gap-1 border-l border-gray-200 pl-2">
            <button
              type="button"
              onClick={() => setTravelMode('walking')}
              aria-label="Rute jalan kaki"
              title="Jalan kaki"
              className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors"
              style={
                travelMode === 'walking'
                  ? { backgroundColor: '#059669', color: '#fff' }
                  : { backgroundColor: '#f3f4f6', color: '#6b7280' }
              }
            >
              <i className="ri-walk-line" style={{ fontSize: 16 }} />
            </button>
            <button
              type="button"
              onClick={() => setTravelMode('driving')}
              aria-label="Rute berkendara"
              title="Berkendara"
              className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors"
              style={
                travelMode === 'driving'
                  ? { backgroundColor: '#059669', color: '#fff' }
                  : { backgroundColor: '#f3f4f6', color: '#6b7280' }
              }
            >
              <i className="ri-car-line" style={{ fontSize: 16 }} />
            </button>
          </div>
        </div>

        {/* Interactive OpenStreetMap / Leaflet Map */}
        <div className="relative overflow-hidden rounded-2xl bg-gray-200 shadow-sm">
          <div ref={mapContainerRef} className="z-0 h-[275px] w-full" />
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Pusatkan ke lokasi saya"
            className="absolute bottom-3 right-3 z-[400] flex items-center gap-1 rounded-xl bg-white/95 px-2.5 py-1.5 text-[11px] font-extrabold shadow-md active:scale-95"
            style={{ color: NAVY }}
          >
            <i className="ri-focus-3-line" style={{ fontSize: 14, color: '#059669' }} />
            Lokasi Saya
          </button>
        </div>

        {/* Active Route Banner */}
        {(routeInfo || routing) && (
          <div
            className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-sm"
            style={{ backgroundColor: '#059669' }}
          >
            <i
              className={
                routing
                  ? 'ri-loader-4-line animate-spin'
                  : routeInfo?.travelMode === 'walking'
                    ? 'ri-walk-line'
                    : 'ri-car-line'
              }
              style={{ fontSize: 20 }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold">
                {routing ? 'Menghitung rute terbaik…' : routeInfo?.mosqueName}
              </p>
              {!routing && routeInfo && (
                <p className="text-[11px] text-white/90">
                  Estimasi {routeInfo.durationText} ·{' '}
                  {formatDistanceMeters(routeInfo.distanceMeters)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setRouteTarget(null);
                setRouteInfo(null);
                setRouteCoords([]);
              }}
              className="rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(
              [
                { id: 'all', label: `Semua (${mosques.length})` },
                {
                  id: 'masjid',
                  label: `Masjid (${mosques.filter((m) => m.category === 'masjid').length})`,
                },
                {
                  id: 'musholla',
                  label: `Musholla (${mosques.filter((m) => m.category === 'musholla').length})`,
                },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className="rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors"
                style={
                  categoryFilter === cat.id
                    ? { backgroundColor: NAVY, color: '#fff' }
                    : { backgroundColor: '#fff', color: '#4b5563' }
                }
              >
                {cat.label}
              </button>
            ))}
          </div>
          {searching && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-gray-500">
              <i className="ri-loader-4-line animate-spin" style={{ fontSize: 13 }} />
              Mencari…
            </span>
          )}
        </div>

        {/* Results List */}
        <div className="space-y-2.5">
          {searchError && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
              {searchError}
            </div>
          )}

          {!searching && !searchError && filteredMosques.length === 0 && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-xs font-bold" style={{ color: NAVY }}>
                Tidak ditemukan masjid dalam radius {radius / 1000} km
              </p>
              <p className="mt-1 text-[11px] text-gray-500">
                Coba perluas radius pencarian atau perbarui lokasi GPS Anda.
              </p>
              {radius < 10000 && (
                <button
                  type="button"
                  onClick={() => setRadius(radius < 5000 ? 5000 : 10000)}
                  className="mt-3 rounded-xl px-4 py-2 text-xs font-bold text-white active:scale-95"
                  style={{ backgroundColor: NAVY }}
                >
                  Perluas ke {radius < 5000 ? '5 km' : '10 km'}
                </button>
              )}
            </div>
          )}

          {filteredMosques.map((mosque) => {
            const isSelected = mosque.id === selectedId;
            const isRouting = routeTarget?.id === mosque.id;
            const mapsHref = `https://www.google.com/maps/dir/?api=1&destination=${mosque.lat},${mosque.lng}`;

            return (
              <div
                key={mosque.id}
                className="rounded-2xl border bg-white p-3.5 shadow-sm transition-colors"
                style={{
                  borderColor: isSelected || isRouting ? '#059669' : 'rgba(30,58,95,0.1)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(mosque.id);
                    mapRef.current?.setView([mosque.lat, mosque.lng], 16, { animate: true });
                  }}
                  className="flex w-full items-start gap-3 text-left"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: isSelected ? '#059669' : `${NAVY}12`,
                      color: isSelected ? '#FFFFFF' : '#059669',
                    }}
                  >
                    <i className="ri-ancient-pavilion-line" style={{ fontSize: 20 }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="truncate text-sm font-extrabold"
                        style={{ color: NAVY }}
                      >
                        {mosque.name}
                      </span>
                      <span
                        className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase"
                        style={
                          mosque.category === 'musholla'
                            ? { backgroundColor: '#CCFBF1', color: '#0F766E' }
                            : { backgroundColor: '#EEF3F9', color: NAVY }
                        }
                      >
                        {mosque.category}
                      </span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-gray-500">
                      {mosque.address}
                    </span>
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700">
                      <i className="ri-map-pin-range-line" style={{ fontSize: 12 }} />
                      {formatDistanceMeters(mosque.distanceMeters)}
                    </span>
                  </span>
                </button>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(8);
                      setSelectedId(mosque.id);
                      setRouteTarget(mosque);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white active:scale-[0.98]"
                    style={{ backgroundColor: isRouting ? '#059669' : NAVY }}
                  >
                    <i className="ri-route-line" style={{ fontSize: 15, color: GOLD }} />
                    {isRouting ? 'Rute Ditampilkan' : 'Lihat Rute'}
                  </button>

                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold active:scale-[0.98]"
                    style={{ backgroundColor: '#EEF3F9', color: NAVY }}
                  >
                    <i className="ri-navigation-line" style={{ fontSize: 15 }} />
                    Navigasi
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <TrackerFab current="masjid" />
    </PageShell>
  );
}
