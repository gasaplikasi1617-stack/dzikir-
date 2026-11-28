/// <reference types="google.maps" />
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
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
import { formatDistanceMeters, getDistanceBetweenKm } from '../utils/qibla';

interface MosqueItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  rating: number | null;
  ratingCount: number | null;
  googleMapsUri: string | null;
  isOpenNow: boolean | null;
  placeObj: google.maps.places.Place;
}

interface ActiveRouteInfo {
  mosqueId: string;
  mosqueName: string;
  distanceMeters: number;
  durationText: string;
  travelMode: 'WALKING' | 'DRIVING';
}

const RADIUS_OPTIONS = [
  { value: 1000, label: '1 km' },
  { value: 3000, label: '3 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
];

function isQuotaError(err: unknown): boolean {
  const text = String(err instanceof Error ? err.message : err ?? '');
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  );
}

function formatDurationMs(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  if (totalMin < 60) return `${totalMin} mnt`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
}

function MasjidMapContent({
  location,
  radius,
  travelMode,
  selectedId,
  routeTarget,
  onSelectMosque,
  onMosquesLoaded,
  onSearchStateChange,
  onRouteComputed,
}: {
  location: UserLocation;
  radius: number;
  travelMode: 'WALKING' | 'DRIVING';
  selectedId: string | null;
  routeTarget: MosqueItem | null;
  onSelectMosque: (mosque: MosqueItem | null) => void;
  onMosquesLoaded: (list: MosqueItem[], error: string | null) => void;
  onSearchStateChange: (loading: boolean) => void;
  onRouteComputed: (info: ActiveRouteInfo | null) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const apiStatus = useApiLoadingStatus();

  const [mosques, setMosques] = useState<MosqueItem[]>([]);
  const [markerRefs, setMarkerRefs] = useState<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const registerMarkerRef = useCallback(
    (id: string) => (el: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerRefs((prev) => {
        if (prev[id] === el) return prev;
        return { ...prev, [id]: el };
      });
    },
    []
  );

  // Recenter map smoothly when user location changes
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: location.lat, lng: location.lng });
  }, [map, location.lat, location.lng]);

  // Search nearby mosques using modern Places API (New) Place.searchNearby
  useEffect(() => {
    if (!placesLib) return;
    let cancelled = false;

    const runSearch = async () => {
      onSearchStateChange(true);
      try {
        const { places } = await placesLib.Place.searchNearby({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'googleMapsURI',
            'regularOpeningHours',
          ],
          locationRestriction: {
            center: { lat: location.lat, lng: location.lng },
            radius,
          },
          includedTypes: ['mosque'],
          maxResultCount: 15,
          rankPreference: placesLib.SearchNearbyRankPreference.DISTANCE,
          language: 'id',
          region: 'ID',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        if (cancelled) return;

        const mapped: MosqueItem[] = (places ?? [])
          .filter((p) => p.location != null)
          .map((p) => {
            const pLat = p.location!.lat();
            const pLng = p.location!.lng();
            const distKm = getDistanceBetweenKm(location.lat, location.lng, pLat, pLng);
            let isOpenNow: boolean | null = null;
            try {
              // Optional check if opening hours exist
              if (p.regularOpeningHours?.periods?.length) {
                isOpenNow = true;
              }
            } catch {
              isOpenNow = null;
            }
            return {
              id: p.id || `${pLat},${pLng}`,
              name: p.displayName || 'Masjid',
              address: p.formattedAddress || 'Alamat tidak tersedia',
              lat: pLat,
              lng: pLng,
              distanceMeters: Math.round(distKm * 1000),
              rating: typeof p.rating === 'number' ? p.rating : null,
              ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
              googleMapsUri: p.googleMapsURI ?? null,
              isOpenNow,
              placeObj: p,
            };
          })
          .sort((a, b) => a.distanceMeters - b.distanceMeters);

        setMosques(mapped);
        onMosquesLoaded(mapped, null);

        if (map && mapped.length > 0) {
          const bounds = new google.maps.LatLngBounds();
          bounds.extend({ lat: location.lat, lng: location.lng });
          mapped.slice(0, 6).forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
          map.fitBounds(bounds, { top: 40, right: 32, bottom: 40, left: 32 });
        }
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setMosques([]);
        onMosquesLoaded(
          [],
          'Gagal memuat data masjid sekitar. Periksa koneksi atau coba ubah radius.'
        );
      } finally {
        if (!cancelled) onSearchStateChange(false);
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [placesLib, map, location.lat, location.lng, radius, onMosquesLoaded, onSearchStateChange]);

  // Clear and recompute route using modern Routes API Route.computeRoutes
  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !routeTarget) {
      onRouteComputed(null);
      return;
    }

    let cancelled = false;

    const compute = async () => {
      try {
        const { routes } = await routesLib.Route.computeRoutes({
          origin: { lat: location.lat, lng: location.lng },
          destination: { lat: routeTarget.lat, lng: routeTarget.lng },
          travelMode,
          fields: ['path', 'durationMillis', 'distanceMeters', 'viewport'],
          language: 'id',
          region: 'ID',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        if (cancelled) return;

        const route = routes?.[0];
        if (!route) {
          onRouteComputed(null);
          return;
        }

        const created = route.createPolylines({
          polylineOptions: {
            strokeColor: '#059669',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          },
        });
        created.forEach((poly) => poly.setMap(map));
        polylinesRef.current = created;

        if (route.viewport) {
          map.fitBounds(route.viewport, { top: 44, right: 36, bottom: 44, left: 36 });
        }

        onRouteComputed({
          mosqueId: routeTarget.id,
          mosqueName: routeTarget.name,
          distanceMeters: route.distanceMeters ?? routeTarget.distanceMeters,
          durationText: route.durationMillis ? formatDurationMs(route.durationMillis) : '—',
          travelMode,
        });
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteComputed(null);
        showToast('Rute Tidak Tersedia', 'Silakan buka Google Maps untuk navigasi.', 2200);
      }
    };

    void compute();
    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, location.lat, location.lng, routeTarget, travelMode, onRouteComputed]);

  const selectedMosque = useMemo(
    () => mosques.find((m) => m.id === selectedId) ?? null,
    [mosques, selectedId]
  );

  if (apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="flex h-[270px] w-full flex-col items-center justify-center rounded-2xl bg-white p-5 text-center shadow-sm">
        <i className="ri-map-pin-time-line text-amber-600" style={{ fontSize: 30 }} />
        <p className="mt-2 text-xs font-extrabold" style={{ color: NAVY }}>
          Peta Google Maps tidak dapat dimuat
        </p>
        <p className="mt-1 text-[11px] text-gray-500">
          Periksa koneksi internet atau batas kuota API Maps Anda.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[270px] w-full overflow-hidden rounded-2xl bg-gray-200 shadow-sm">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: location.lat, lng: location.lng }}
        defaultZoom={15}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onClick={() => onSelectMosque(null)}
      >
        {/* Current user location marker */}
        <AdvancedMarker
          position={{ lat: location.lat, lng: location.lng }}
          title={`Lokasi Anda (${location.name})`}
          zIndex={50}
        >
          <div className="flex flex-col items-center">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow"
              style={{ backgroundColor: NAVY }}
            >
              Anda
            </span>
            <span
              className="mt-0.5 h-3.5 w-3.5 rounded-full border-2 border-white shadow"
              style={{ backgroundColor: GOLD }}
            />
          </div>
        </AdvancedMarker>

        {/* Nearby mosque markers */}
        {mosques.map((mosque, idx) => {
          const isSelected = mosque.id === selectedId;
          return (
            <AdvancedMarker
              key={mosque.id}
              ref={registerMarkerRef(mosque.id)}
              position={{ lat: mosque.lat, lng: mosque.lng }}
              title={mosque.name}
              zIndex={isSelected ? 40 : 20 - idx}
              onClick={() => {
                onSelectMosque(mosque);
                map?.panTo({ lat: mosque.lat, lng: mosque.lng });
              }}
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-md transition-transform"
                style={{
                  backgroundColor: isSelected ? GOLD : '#059669',
                  color: isSelected ? NAVY : '#FFFFFF',
                  transform: isSelected ? 'scale(1.18)' : 'scale(1)',
                }}
              >
                <i className="ri-ancient-pavilion-fill" style={{ fontSize: 15 }} />
              </div>
            </AdvancedMarker>
          );
        })}

        {selectedMosque && markerRefs[selectedMosque.id] && (
          <InfoWindow
            anchor={markerRefs[selectedMosque.id]}
            maxWidth={240}
            onCloseClick={() => onSelectMosque(null)}
          >
            <div className="p-0.5">
              <p className="text-xs font-extrabold text-[#1E3A5F]">{selectedMosque.name}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-gray-600">
                {selectedMosque.address}
              </p>
              <p className="mt-1 text-[11px] font-bold text-emerald-700">
                Jarak: {formatDistanceMeters(selectedMosque.distanceMeters)}
                {selectedMosque.rating !== null && ` · ★ ${selectedMosque.rating.toFixed(1)}`}
              </p>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}

export function MasjidTerdekatPage() {
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [locating, setLocating] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [radius, setRadius] = useState<number>(3000);
  const [travelMode, setTravelMode] = useState<'WALKING' | 'DRIVING'>('WALKING');

  const [mosques, setMosques] = useState<MosqueItem[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeTarget, setRouteTarget] = useState<MosqueItem | null>(null);
  const [routeInfo, setRouteInfo] = useState<ActiveRouteInfo | null>(null);

  // Resolve Maps browser key from Vite env or /api/maps-config
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
  const [apiKey, setApiKey] = useState<string>(envKey);
  const [keyLoading, setKeyLoading] = useState<boolean>(!envKey);

  useEffect(() => {
    if (envKey) {
      setApiKey(envKey);
      setKeyLoading(false);
      return;
    }
    let cancelled = false;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        if (cancelled) return;
        setApiKey(data.apiKey ?? '');
      })
      .catch(() => {
        if (!cancelled) setApiKey('');
      })
      .finally(() => {
        if (!cancelled) setKeyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [envKey]);

  useEffect(() => {
    return subscribeLocationChange(() => setLocation(getStoredLocation()));
  }, []);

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

  const handleMosquesLoaded = useCallback((list: MosqueItem[], err: string | null) => {
    setMosques(list);
    setSearchError(err);
  }, []);

  const handleSelectMosque = useCallback((mosque: MosqueItem | null) => {
    setSelectedId(mosque ? mosque.id : null);
  }, []);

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
              onClick={() => setTravelMode('WALKING')}
              aria-label="Rute jalan kaki"
              title="Jalan kaki"
              className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors"
              style={
                travelMode === 'WALKING'
                  ? { backgroundColor: '#059669', color: '#fff' }
                  : { backgroundColor: '#f3f4f6', color: '#6b7280' }
              }
            >
              <i className="ri-walk-line" style={{ fontSize: 16 }} />
            </button>
            <button
              type="button"
              onClick={() => setTravelMode('DRIVING')}
              aria-label="Rute berkendara"
              title="Berkendara"
              className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors"
              style={
                travelMode === 'DRIVING'
                  ? { backgroundColor: '#059669', color: '#fff' }
                  : { backgroundColor: '#f3f4f6', color: '#6b7280' }
              }
            >
              <i className="ri-car-line" style={{ fontSize: 16 }} />
            </button>
          </div>
        </div>

        {/* Google Map */}
        {keyLoading ? (
          <div className="flex h-[270px] w-full flex-col items-center justify-center rounded-2xl bg-white shadow-sm">
            <i className="ri-loader-4-line animate-spin" style={{ fontSize: 26, color: NAVY }} />
            <p className="mt-2 text-xs font-semibold text-gray-500">Memuat peta Google Maps…</p>
          </div>
        ) : !apiKey ? (
          <div className="flex h-[220px] w-full flex-col items-center justify-center rounded-2xl bg-white p-5 text-center shadow-sm">
            <i className="ri-map-2-line text-amber-600" style={{ fontSize: 30 }} />
            <p className="mt-2 text-xs font-extrabold" style={{ color: NAVY }}>
              Kunci API Google Maps belum aktif
            </p>
            <p className="mt-1 text-[11px] text-gray-500">
              Muat ulang halaman setelah aktivasi Google Maps selesai untuk menampilkan peta masjid
              terdekat.
            </p>
          </div>
        ) : (
          <APIProvider
            apiKey={apiKey}
            language="id"
            region="ID"
            libraries={['places', 'marker', 'routes', 'geometry']}
          >
            <MasjidMapContent
              location={location}
              radius={radius}
              travelMode={travelMode}
              selectedId={selectedId}
              routeTarget={routeTarget}
              onSelectMosque={handleSelectMosque}
              onMosquesLoaded={handleMosquesLoaded}
              onSearchStateChange={setSearching}
              onRouteComputed={setRouteInfo}
            />
          </APIProvider>
        )}

        {/* Active Route Info Banner */}
        {routeInfo && (
          <div
            className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-sm"
            style={{ backgroundColor: '#059669' }}
          >
            <i
              className={routeInfo.travelMode === 'WALKING' ? 'ri-walk-line' : 'ri-car-line'}
              style={{ fontSize: 20 }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold">{routeInfo.mosqueName}</p>
              <p className="text-[11px] text-white/90">
                Estimasi {routeInfo.durationText} · {formatDistanceMeters(routeInfo.distanceMeters)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRouteTarget(null);
                setRouteInfo(null);
              }}
              aria-label="Tutup rute"
              className="rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Results List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-extrabold" style={{ color: NAVY }}>
              Daftar Masjid Sekitar ({mosques.length})
            </p>
            {searching && (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-gray-500">
                <i className="ri-loader-4-line animate-spin" style={{ fontSize: 13 }} />
                Mencari…
              </span>
            )}
          </div>

          {searchError && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
              {searchError}
            </div>
          )}

          {!searching && !searchError && mosques.length === 0 && apiKey && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-xs font-bold" style={{ color: NAVY }}>
                Tidak ditemukan masjid dalam radius {radius / 1000} km
              </p>
              <p className="mt-1 text-[11px] text-gray-500">
                Coba pilih radius yang lebih luas (5 km atau 10 km) atau perbarui lokasi GPS Anda.
              </p>
            </div>
          )}

          {mosques.map((mosque) => {
            const isSelected = mosque.id === selectedId;
            const isRouting = routeTarget?.id === mosque.id;
            const mapsHref =
              mosque.googleMapsUri ??
              `https://www.google.com/maps/dir/?api=1&destination=${mosque.lat},${mosque.lng}`;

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
                  onClick={() => setSelectedId(mosque.id)}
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
                    <span
                      className="block truncate text-sm font-extrabold"
                      style={{ color: NAVY }}
                    >
                      {mosque.name}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-gray-500">
                      {mosque.address}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span
                        className="rounded-md px-1.5 py-0.5 tabular-nums"
                        style={{ backgroundColor: '#DCFCE7', color: '#047857' }}
                      >
                        {formatDistanceMeters(mosque.distanceMeters)}
                      </span>
                      {mosque.rating !== null && (
                        <span className="text-amber-700 tabular-nums">
                          ★ {mosque.rating.toFixed(1)}
                          {mosque.ratingCount ? ` (${mosque.ratingCount})` : ''}
                        </span>
                      )}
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
                    <i className="ri-external-link-line" style={{ fontSize: 15 }} />
                    Google Maps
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
