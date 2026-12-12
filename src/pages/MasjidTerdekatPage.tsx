import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  InfoWindow,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Crosshair,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Route,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconMasjid } from '../components/Icons';
import { PageShell } from '../components/PageShell';
import { TrackerFab } from '../components/TrackerFab';
import { GOLD, NAVY } from '../data/dzikirMeta';
import { showToast } from '../utils/dzikirStorage';
import {
  autoDetectGpsIfNeeded,
  detectGpsLocation,
  formatCityDisplayName,
  getStoredLocation,
  subscribeLocationChange,
  type UserLocation,
} from '../utils/prayerAndHijri';
import { formatDistanceMeters } from '../utils/qibla';

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface MosqueItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  category: 'masjid' | 'musholla';
  googleMapsUri?: string;
}

interface ActiveRouteInfo {
  mosqueId: string;
  mosqueName: string;
  distanceMeters: number;
  durationText: string;
  travelMode: 'walking' | 'driving';
  source: 'google' | 'osrm' | 'direct';
}

const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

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

function classifyMosqueCategory(name: string): 'masjid' | 'musholla' {
  const lower = name.toLowerCase();
  if (
    lower.includes('musholla') ||
    lower.includes('mushola') ||
    lower.includes('musalla') ||
    lower.includes('surau') ||
    lower.includes('langgar')
  ) {
    return 'musholla';
  }
  return 'masjid';
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  const upper = raw.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('OVER_QUOTA') ||
    upper.includes('QUOTA') ||
    upper.includes('429')
  );
}

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type') ?? '').toLowerCase().includes('application/json');
}

const MOSQUE_NAME_RE =
  /(masjid|mesjid|mushol+a|musal+a|mushalla|mosque|surau|langgar|jami|baitul|nurul|darul|islamic|istiqlal|\b(al|ar|as|at|an|ash)[- ])/i;

function isGenericMosqueName(name: string): boolean {
  return /^(masjid|mesjid|mushol+a|musal+a|mushalla|mosque)$/i.test(name.trim());
}

function mergeMosqueLists(lists: MosqueItem[][], limit = 30): MosqueItem[] {
  const byCoord = new Map<string, MosqueItem>();
  for (const list of lists) {
    for (const item of list) {
      const key = `${item.lat.toFixed(4)},${item.lng.toFixed(4)}`;
      const existing = byCoord.get(key);
      if (!existing) {
        byCoord.set(key, item);
        continue;
      }
      const exGen = isGenericMosqueName(existing.name);
      const nxGen = isGenericMosqueName(item.name);
      if (
        (exGen && !nxGen) ||
        (exGen === nxGen &&
          existing.address === 'Alamat tersedia di peta' &&
          item.address !== 'Alamat tersedia di peta')
      ) {
        byCoord.set(key, item);
      }
    }
  }
  const deduped = Array.from(byCoord.values());
  deduped.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return deduped.slice(0, limit);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
  parentSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

async function fetchDirectBrowserMosques(
  lat: number,
  lng: number,
  radius: number,
  signal?: AbortSignal
): Promise<MosqueItem[]> {
  const latDelta = Math.max(0.015, (radius / 111320) * 1.35);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lngDelta = Math.max(0.015, (radius / (111320 * cosLat)) * 1.35);
  const bbox = `${(lng - lngDelta).toFixed(5)},${(lat - latDelta).toFixed(5)},${(
    lng + lngDelta
  ).toFixed(5)},${(lat + latDelta).toFixed(5)}`;

  const queryArcGis = async (singleLine?: string): Promise<MosqueItem[]> => {
    const params = new URLSearchParams({
      f: 'json',
      category: 'Mosque',
      location: `${lng},${lat}`,
      maxLocations: '30',
      outFields: 'PlaceName,Place_addr,Type',
    });
    if (singleLine) params.set('singleLine', singleLine);

    const r = await fetchWithTimeout(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
      undefined,
      5000,
      signal
    );
    if (!r.ok) return [];
    const j = (await r.json()) as {
      candidates?: Array<{
        address?: string;
        location?: { x?: number; y?: number };
        attributes?: { PlaceName?: string; Place_addr?: string };
      }>;
    };
    const out: MosqueItem[] = [];
    for (const c of j.candidates ?? []) {
      const pLat = c.location?.y;
      const pLng = c.location?.x;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      const dist = haversineMeters(lat, lng, pLat, pLng);
      if (dist > radius) continue;
      const name = (c.attributes?.PlaceName || c.address || 'Masjid').trim();
      if (!MOSQUE_NAME_RE.test(name)) continue;
      out.push({
        id: `arc-${pLat.toFixed(5)},${pLng.toFixed(5)}`,
        name,
        address: c.attributes?.Place_addr || 'Alamat tersedia di peta',
        lat: pLat,
        lng: pLng,
        distanceMeters: dist,
        category: classifyMosqueCategory(name),
      });
    }
    return out;
  };

  const queryPhoton = async (q: string, withTag: boolean): Promise<MosqueItem[]> => {
    const url =
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}` +
      (withTag ? `&osm_tag=amenity:place_of_worship&bbox=${bbox}` : '') +
      `&lat=${lat}&lon=${lng}&limit=30`;

    const r = await fetchWithTimeout(url, undefined, 5000, signal);
    if (!r.ok) return [];
    const j = (await r.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          osm_id?: number;
          osm_type?: string;
          name?: string;
          street?: string;
          district?: string;
          city?: string;
        };
      }>;
    };
    const out: MosqueItem[] = [];
    for (const f of j.features ?? []) {
      const coords = f.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;
      const [fLng, fLat] = coords;
      if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;
      const dist = haversineMeters(lat, lng, fLat, fLng);
      if (dist > radius) continue;
      const p = f.properties ?? {};
      const name = (p.name ?? '').trim() || 'Masjid';
      if (!withTag && !MOSQUE_NAME_RE.test(name)) continue;
      out.push({
        id: p.osm_id ? `${p.osm_type ?? 'n'}-${p.osm_id}` : `${fLat.toFixed(4)},${fLng.toFixed(4)}`,
        name,
        address: [p.street, p.district, p.city].filter(Boolean).join(', ') || 'Alamat tersedia di peta',
        lat: fLat,
        lng: fLng,
        distanceMeters: dist,
        category: classifyMosqueCategory(name),
      });
    }
    return out;
  };

  const settled = await Promise.allSettled([
    queryArcGis(),
    queryArcGis('masjid'),
    queryArcGis('musholla'),
    queryPhoton('masjid', true),
    queryPhoton('musholla', true),
    queryPhoton('masjid', false),
  ]);

  const lists = settled
    .filter((s): s is PromiseFulfilledResult<MosqueItem[]> => s.status === 'fulfilled')
    .map((s) => s.value);

  return mergeMosqueLists(lists, 30);
}

async function fetchServerMosques(
  lat: number,
  lng: number,
  radius: number,
  signal?: AbortSignal
): Promise<MosqueItem[]> {
  try {
    const res = await fetchWithTimeout(
      `/api/nearby-mosques?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(
        lng
      )}&radius=${encodeURIComponent(radius)}`,
      undefined,
      6500,
      signal
    );
    if (isJsonResponse(res)) {
      const data = (await res.json()) as { mosques?: MosqueItem[] };
      if (Array.isArray(data.mosques)) {
        return data.mosques;
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError' && signal?.aborted) throw err;
  }
  return [];
}

async function fetchFallbackRoute(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  travelMode: 'walking' | 'driving',
  signal?: AbortSignal
): Promise<{
  coordinates: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
  source: 'osrm' | 'direct';
}> {
  try {
    const res = await fetch(
      `/api/route?fromLat=${encodeURIComponent(origin.lat)}&fromLng=${encodeURIComponent(
        origin.lng
      )}&toLat=${encodeURIComponent(dest.lat)}&toLng=${encodeURIComponent(
        dest.lng
      )}&mode=${travelMode}`,
      { signal }
    );
    if (isJsonResponse(res)) {
      const data = (await res.json()) as {
        coordinates?: Array<[number, number]>;
        distanceMeters?: number;
        durationSeconds?: number;
        source?: 'osrm' | 'direct';
      };
      return {
        coordinates: Array.isArray(data.coordinates) ? data.coordinates : [],
        distanceMeters:
          data.distanceMeters ?? haversineMeters(origin.lat, origin.lng, dest.lat, dest.lng),
        durationSeconds: data.durationSeconds ?? 120,
        source: data.source ?? 'direct',
      };
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
  }

  try {
    const profile = travelMode === 'walking' ? 'foot' : 'driving';
    const osrm = await fetch(
      `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`,
      { signal }
    );
    if (osrm.ok) {
      const json = (await osrm.json()) as {
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = json.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (route && Array.isArray(coords) && coords.length > 0) {
        return {
          coordinates: coords.map(([lng, lat]) => [lat, lng]),
          distanceMeters: Math.round(
            route.distance ?? haversineMeters(origin.lat, origin.lng, dest.lat, dest.lng)
          ),
          durationSeconds: Math.round(route.duration ?? 60),
          source: 'osrm',
        };
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
  }

  const dist = haversineMeters(origin.lat, origin.lng, dest.lat, dest.lng);
  const speedMps = travelMode === 'walking' ? 1.3 : 8.3;
  return {
    coordinates: [
      [origin.lat, origin.lng],
      [dest.lat, dest.lng],
    ],
    distanceMeters: dist,
    durationSeconds: Math.max(60, Math.round(dist / speedMps)),
    source: 'direct',
  };
}

interface GoogleMapBridgeProps {
  location: UserLocation;
  radius: number;
  travelMode: 'walking' | 'driving';
  filteredMosques: MosqueItem[];
  selectedId: string | null;
  routeTarget: MosqueItem | null;
  recenterSignal: number;
  onSelectMosque: (id: string | null) => void;
  onMosquesResult: (items: MosqueItem[]) => void;
  onSearchingChange: (searching: boolean) => void;
  onSearchError: (msg: string | null) => void;
  onRouteInfoChange: (info: ActiveRouteInfo | null) => void;
  onRoutingChange: (routing: boolean) => void;
  onSdkFailed: () => void;
}

function GoogleMapBridge({
  location,
  radius,
  travelMode,
  filteredMosques,
  selectedId,
  routeTarget,
  recenterSignal,
  onSelectMosque,
  onMosquesResult,
  onSearchingChange,
  onSearchError,
  onRouteInfoChange,
  onRoutingChange,
  onSdkFailed,
}: GoogleMapBridgeProps) {
  const status = useApiLoadingStatus();
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const markerMapRef = useRef<Record<string, google.maps.marker.AdvancedMarkerElement | null>>({});
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onSdkFailed();
    }
  }, [status, onSdkFailed]);

  // Center map on user location when recenter clicked or location changes (without active route)
  useEffect(() => {
    if (!map || routeTarget) return;
    map.panTo({ lat: location.lat, lng: location.lng });
    if (recenterSignal > 0) {
      map.setZoom(15);
    }
  }, [map, location.lat, location.lng, recenterSignal, routeTarget]);

  // Pan to selected mosque when user clicks a card
  useEffect(() => {
    if (!map || !selectedId || routeTarget) return;
    const found = filteredMosques.find((m) => m.id === selectedId);
    if (found) {
      map.panTo({ lat: found.lat, lng: found.lng });
      const currentZoom = map.getZoom() ?? 15;
      if (currentZoom < 16) map.setZoom(16);
    }
  }, [map, selectedId, filteredMosques, routeTarget]);

  // Fit bounds when nearby mosques first load
  useEffect(() => {
    if (!map || routeTarget || selectedId || filteredMosques.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: location.lat, lng: location.lng });
    filteredMosques.slice(0, 6).forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    map.fitBounds(bounds, { top: 28, right: 28, bottom: 28, left: 28 });
  }, [map, filteredMosques, location.lat, location.lng, routeTarget, selectedId]);

  // Search nearby mosques via Google Places API (New) SDK and merge/fallback cleanly
  useEffect(() => {
    if (!placesLib) return;
    const controller = new AbortController();
    let cancelled = false;

    const extractLatLng = (loc: google.maps.LatLng | google.maps.LatLngLiteral | undefined | null) => {
      if (!loc) return null;
      const latVal = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
      const lngVal = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
      return typeof latVal === 'number' && typeof lngVal === 'number'
        ? { lat: latVal, lng: lngVal }
        : null;
    };

    const runSearch = async () => {
      try {
        const { places } = await placesLib.Place.searchNearby({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
          locationRestriction: {
            center: { lat: location.lat, lng: location.lng },
            radius,
          },
          includedTypes: ['mosque'],
          rankPreference: placesLib.SearchNearbyRankPreference.DISTANCE,
          language: 'id',
          maxResultCount: 20,
        });

        if (cancelled) return;

        const mapped: MosqueItem[] = (places ?? [])
          .map((p): MosqueItem | null => {
            const coords = extractLatLng(
              p.location as unknown as google.maps.LatLng | google.maps.LatLngLiteral | undefined
            );
            if (!coords) return null;
            const name = (p.displayName ?? '').trim() || 'Masjid';
            return {
              id: p.id || `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`,
              name,
              address: p.formattedAddress ?? 'Alamat tersedia di peta',
              lat: coords.lat,
              lng: coords.lng,
              distanceMeters: haversineMeters(location.lat, location.lng, coords.lat, coords.lng),
              category: classifyMosqueCategory(name),
              googleMapsUri: p.googleMapsURI ?? undefined,
            };
          })
          .filter((item): item is MosqueItem => item !== null)
          .sort((a, b) => a.distanceMeters - b.distanceMeters);

        if (mapped.length > 0) {
          const mosqueRe =
            /(masjid|mesjid|mushol+a|musal+a|mushalla|mosque|surau|langgar|jami|baitul|nurul|darul|islamic|istiqlal|agung|al[- ]|ar[- ]|as[- ]|at[- ]|an[- ]|ash[- ])/i;
          const cleanMapped = mapped.filter((m) => mosqueRe.test(m.name));
          onMosquesResult(cleanMapped.length >= 3 ? cleanMapped : mapped);
          onSearchError(null);
        }
        onSearchingChange(false);
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        // Fallback request runs directly in MasjidTerdekatPage so pins & list remain active
        if (!cancelled) onSearchingChange(false);
      }
    };

    void runSearch();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [placesLib, location.lat, location.lng, radius, onMosquesResult, onSearchingChange, onSearchError]);


  // Compute and draw route via Google Routes JS SDK with fallback
  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (!routeTarget) {
      clearPolylines();
      onRouteInfoChange(null);
      onRoutingChange(false);
      return;
    }

    if (!map) return;

    const controller = new AbortController();
    let cancelled = false;
    onRoutingChange(true);

    const runRoute = async () => {
      clearPolylines();

      if (routesLib) {
        try {
          const res = await routesLib.Route.computeRoutes({
            origin: { lat: location.lat, lng: location.lng },
            destination: { lat: routeTarget.lat, lng: routeTarget.lng },
            travelMode:
              travelMode === 'walking'
                ? routesLib.TravelMode.WALKING
                : routesLib.TravelMode.DRIVING,
            fields: ['durationMillis', 'distanceMeters', 'path', 'viewport'],
            language: 'id',
            internalUsageAttributionIds: [ATTRIBUTION_ID],
          });

          if (cancelled) return;
          const primaryRoute = res.routes?.[0];
          if (primaryRoute) {
            const lines = primaryRoute.createPolylines({
              polylineOptions: {
                strokeColor: '#059669',
                strokeOpacity: 0.92,
                strokeWeight: 5,
              },
            });
            lines.forEach((line) => line.setMap(map));
            polylinesRef.current = lines;

            if (primaryRoute.viewport) {
              map.fitBounds(primaryRoute.viewport, { top: 36, right: 36, bottom: 36, left: 36 });
            }

            const distMeters =
              typeof primaryRoute.distanceMeters === 'number'
                ? primaryRoute.distanceMeters
                : routeTarget.distanceMeters;
            const durSec =
              typeof primaryRoute.durationMillis === 'number'
                ? Math.max(60, Math.round(primaryRoute.durationMillis / 1000))
                : 120;

            onRouteInfoChange({
              mosqueId: routeTarget.id,
              mosqueName: routeTarget.name,
              distanceMeters: distMeters,
              durationText: formatDurationSeconds(durSec),
              travelMode,
              source: 'google',
            });
            onRoutingChange(false);
            return;
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        }
      }

      // Fallback route polyline drawn directly on Google Map
      try {
        const fallback = await fetchFallbackRoute(
          { lat: location.lat, lng: location.lng },
          { lat: routeTarget.lat, lng: routeTarget.lng },
          travelMode,
          controller.signal
        );
        if (cancelled) return;

        const pathCoords =
          fallback.coordinates.length >= 2
            ? fallback.coordinates.map(([lat, lng]) => ({ lat, lng }))
            : [
                { lat: location.lat, lng: location.lng },
                { lat: routeTarget.lat, lng: routeTarget.lng },
              ];

        const line = new google.maps.Polyline({
          path: pathCoords,
          geodesic: true,
          strokeColor: '#059669',
          strokeOpacity: fallback.source === 'direct' ? 0.8 : 0.92,
          strokeWeight: 5,
          map,
        });
        polylinesRef.current = [line];

        const bounds = new google.maps.LatLngBounds();
        pathCoords.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { top: 36, right: 36, bottom: 36, left: 36 });

        onRouteInfoChange({
          mosqueId: routeTarget.id,
          mosqueName: routeTarget.name,
          distanceMeters: fallback.distanceMeters,
          durationText: formatDurationSeconds(fallback.durationSeconds),
          travelMode,
          source: fallback.source,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || cancelled) return;
        onRouteInfoChange(null);
      } finally {
        if (!cancelled) onRoutingChange(false);
      }
    };

    void runRoute();

    return () => {
      cancelled = true;
      controller.abort();
      clearPolylines();
    };
  }, [
    map,
    routesLib,
    routeTarget,
    travelMode,
    location.lat,
    location.lng,
    onRouteInfoChange,
    onRoutingChange,
  ]);

  const selectedMosque = useMemo(
    () => filteredMosques.find((m) => m.id === selectedId) ?? null,
    [filteredMosques, selectedId]
  );
  const selectedMarker = selectedMosque ? markerMapRef.current[selectedMosque.id] : null;

  return (
    <>
      <AdvancedMarker
        position={{ lat: location.lat, lng: location.lng }}
        title={`Lokasi Anda (${location.name})`}
        zIndex={500}
      >
        <div className="flex flex-col items-center">
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow-md"
            style={{ backgroundColor: NAVY }}
          >
            Anda
          </span>
          <span
            className="mt-0.5 h-3.5 w-3.5 rounded-full border-2 border-white shadow-md"
            style={{ backgroundColor: GOLD }}
          />
        </div>
      </AdvancedMarker>

      {filteredMosques.map((m) => {
        const isSelected = m.id === selectedId || m.id === routeTarget?.id;
        return (
          <AdvancedMarker
            key={m.id}
            ref={(el) => {
              markerMapRef.current[m.id] = el;
            }}
            position={{ lat: m.lat, lng: m.lng }}
            title={m.name}
            zIndex={isSelected ? 400 : 100}
            onClick={() => onSelectMosque(m.id)}
          >
            <Pin
              background={isSelected ? GOLD : m.category === 'musholla' ? '#0D9488' : '#059669'}
              borderColor="#FFFFFF"
              glyphColor={isSelected ? NAVY : '#FFFFFF'}
              scale={isSelected ? 1.15 : 0.95}
            />
          </AdvancedMarker>
        );
      })}

      {selectedMosque && selectedMarker && (
        <InfoWindow anchor={selectedMarker} maxWidth={220} onCloseClick={() => onSelectMosque(null)}>
          <div className="p-0.5">
            <p className="text-xs font-extrabold" style={{ color: NAVY }}>
              {selectedMosque.name}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-gray-600">{selectedMosque.address}</p>
            <p className="mt-1 text-[11px] font-bold text-emerald-700">
              Jarak: {formatDistanceMeters(selectedMosque.distanceMeters)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function MasjidTerdekatPage() {
  const [location, setLocation] = useState<UserLocation>(() => getStoredLocation());
  const [locating, setLocating] = useState(false);
  const [radius, setRadius] = useState<number>(3000);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'masjid' | 'musholla'>('all');
  const [travelMode, setTravelMode] = useState<'walking' | 'driving'>('walking');
  const [recenterSignal, setRecenterSignal] = useState(0);

  const envApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();
  const [apiKey, setApiKey] = useState<string>(envApiKey);
  const [configLoaded, setConfigLoaded] = useState<boolean>(Boolean(envApiKey));
  const [sdkFailed, setSdkFailed] = useState(false);

  const [mosques, setMosques] = useState<MosqueItem[]>([]);
  const [searching, setSearching] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const googlePlacesWonRef = useRef(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeTarget, setRouteTarget] = useState<MosqueItem | null>(null);
  const [routeInfo, setRouteInfo] = useState<ActiveRouteInfo | null>(null);
  const [routing, setRouting] = useState(false);

  useEffect(() => {
    void autoDetectGpsIfNeeded();
    return subscribeLocationChange(() => setLocation(getStoredLocation()));
  }, []);

  // Automatically fetch Maps key from server environment if not bundled at build time
  useEffect(() => {
    if (envApiKey) return;
    let cancelled = false;
    fetch('/api/maps-config')
      .then(async (res) => {
        if (!isJsonResponse(res)) return { apiKey: '' };
        return (await res.json()) as { apiKey?: string };
      })
      .then((data) => {
        if (cancelled) return;
        const serverKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
        if (serverKey) setApiKey(serverKey);
      })
      .catch(() => {
        // Keyless Google Maps Embed mode remains active seamlessly
      })
      .finally(() => {
        if (!cancelled) setConfigLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [envApiKey]);

  const useJsSdk = Boolean(apiKey) && !sdkFailed;
  const useKeylessEmbed = configLoaded && !useJsSdk;

  const handleGooglePlacesResult = useCallback((items: MosqueItem[]) => {
    if (items.length > 0) {
      googlePlacesWonRef.current = true;
      setMosques(items);
      setSearchError(null);
    }
  }, []);

  // Run server proxy AND direct CORS browser search (ArcGIS + Photon) in parallel
  // so daftar masjid loads in <1s on both AI Studio and Vercel without waiting on slow mirrors.
  useEffect(() => {
    const controller = new AbortController();
    googlePlacesWonRef.current = false;
    setMosques([]);
    setSearching(true);
    setSearchError(null);

    let serverItems: MosqueItem[] = [];
    let browserItems: MosqueItem[] = [];
    let resolvedAny = false;

    const applyMerged = () => {
      if (controller.signal.aborted || googlePlacesWonRef.current) return;
      const merged = mergeMosqueLists([serverItems, browserItems], 30);
      if (merged.length > 0) {
        resolvedAny = true;
        setMosques(merged);
        setSearchError(null);
        setSearching(false);
      }
    };

    const serverTask = fetchServerMosques(location.lat, location.lng, radius, controller.signal).then(
      (items) => {
        serverItems = items;
        applyMerged();
      }
    );

    const browserTask = fetchDirectBrowserMosques(
      location.lat,
      location.lng,
      radius,
      controller.signal
    ).then((items) => {
      browserItems = items;
      applyMerged();
    });

    Promise.allSettled([serverTask, browserTask])
      .then(() => {
        if (controller.signal.aborted) return;
        applyMerged();
        if (!resolvedAny && !googlePlacesWonRef.current) {
          setMosques((prev) => {
            if (prev.length === 0) {
              setSearchError(null);
            }
            return prev;
          });
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setMosques((prev) => {
          if (prev.length === 0 && !googlePlacesWonRef.current) {
            setSearchError('Gagal memuat daftar masjid sekitar. Coba muat ulang.');
          }
          return prev;
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });

    return () => controller.abort();
  }, [location.lat, location.lng, radius, retryTick]);

  // In keyless Google Maps Embed mode, also populate route ETA banner via /api/route
  useEffect(() => {
    if (!useKeylessEmbed) return;
    if (!routeTarget) {
      setRouteInfo(null);
      setRouting(false);
      return;
    }

    const controller = new AbortController();
    setRouting(true);

    fetchFallbackRoute(
      { lat: location.lat, lng: location.lng },
      { lat: routeTarget.lat, lng: routeTarget.lng },
      travelMode,
      controller.signal
    )
      .then((data) => {
        setRouteInfo({
          mosqueId: routeTarget.id,
          mosqueName: routeTarget.name,
          distanceMeters: data.distanceMeters,
          durationText: formatDurationSeconds(data.durationSeconds),
          travelMode,
          source: data.source,
        });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setRouteInfo(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRouting(false);
      });

    return () => controller.abort();
  }, [useKeylessEmbed, routeTarget, travelMode, location.lat, location.lng]);

  const filteredMosques = useMemo(() => {
    if (categoryFilter === 'all') return mosques;
    return mosques.filter((m) => m.category === categoryFilter);
  }, [mosques, categoryFilter]);

  const selectedMosque = useMemo(
    () => filteredMosques.find((m) => m.id === selectedId) ?? null,
    [filteredMosques, selectedId]
  );

  // Google Maps interactive embed URL for instant zero-key fallback
  const embedMapSrc = useMemo(() => {
    if (routeTarget) {
      const dirFlag = travelMode === 'walking' ? 'w' : 'd';
      return `https://maps.google.com/maps?saddr=${location.lat},${location.lng}&daddr=${routeTarget.lat},${routeTarget.lng}&dirflg=${dirFlag}&hl=id&output=embed`;
    }
    if (selectedMosque) {
      return `https://maps.google.com/maps?q=${encodeURIComponent(
        selectedMosque.name
      )}@${selectedMosque.lat},${selectedMosque.lng}&ll=${selectedMosque.lat},${selectedMosque.lng}&z=17&hl=id&output=embed`;
    }
    const zoom = radius >= 10000 ? 13 : radius >= 5000 ? 14 : 15;
    return `https://maps.google.com/maps?q=masjid&ll=${location.lat},${location.lng}&z=${zoom}&hl=id&output=embed`;
  }, [routeTarget, selectedMosque, travelMode, location.lat, location.lng, radius, recenterSignal]);

  const handleRecenter = useCallback(() => {
    navigator.vibrate?.(8);
    setSelectedId(null);
    setRouteTarget(null);
    setRecenterSignal((n) => n + 1);
  }, []);

  const handleSdkFailed = useCallback(() => {
    setSdkFailed(true);
  }, []);

  const handleGpsRefresh = async () => {
    navigator.vibrate?.(10);
    setLocating(true);
    try {
      const next = await detectGpsLocation();
      setLocation(next);
      setRouteTarget(null);
      setSelectedId(null);
      showToast(
        'Lokasi GPS Diperbarui',
        `Mencari masjid di sekitar ${formatCityDisplayName(next)}.`,
        2400
      );
    } catch {
      showToast(
        'Akses GPS Gagal',
        'Aktifkan izin lokasi di browser agar pencarian menyesuaikan kota Anda.',
        2600
      );
    } finally {
      setLocating(false);
    }
  };

  return (
    <PageShell
      title="Cari Masjid"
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
          {locating ? (
            <Loader2 size={19} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
          ) : (
            <Crosshair size={19} strokeWidth={1.75} style={{ color: GOLD }} />
          )}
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
              <MapPin size={19} strokeWidth={1.75} style={{ color: NAVY }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
                  {formatCityDisplayName(location)}
                </p>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={
                    location.source === 'gps'
                      ? { backgroundColor: '#DCFCE7', color: '#16A34A' }
                      : { backgroundColor: '#EEF3F9', color: NAVY }
                  }
                >
                  {location.source === 'gps' ? 'GPS' : 'Default'}
                </span>
              </div>
              <p className="truncate text-[11px] tabular-nums text-gray-500">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </p>
            </div>
            <button
              type="button"
              disabled={locating}
              onClick={() => void handleGpsRefresh()}
              className="flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
              style={{ backgroundColor: NAVY }}
            >
              {locating ? (
                <Loader2 size={14} strokeWidth={1.75} className="animate-spin" style={{ color: GOLD }} />
              ) : (
                <Crosshair size={14} strokeWidth={1.75} style={{ color: GOLD }} />
              )}
              <span>{locating ? 'GPS…' : 'GPS'}</span>
            </button>
          </div>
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
              <Footprints size={16} strokeWidth={1.75} />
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
              <Car size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Interactive Google Map Viewport */}
        <div className="relative h-[275px] overflow-hidden rounded-2xl bg-gray-200 shadow-sm">
          {!configLoaded ? (
            <div className="flex h-full w-full items-center justify-center gap-2 text-xs font-semibold text-gray-500">
              <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
              Memuat Google Maps…
            </div>
          ) : useJsSdk ? (
            <APIProvider
              apiKey={apiKey}
              language="id"
              region="ID"
              libraries={['places', 'marker', 'routes', 'geometry']}
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: location.lat, lng: location.lng }}
                defaultZoom={15}
                gestureHandling="greedy"
                disableDefaultUI
                zoomControl
                internalUsageAttributionIds={[ATTRIBUTION_ID]}
                className="h-full w-full"
              >
                <GoogleMapBridge
                  location={location}
                  radius={radius}
                  travelMode={travelMode}
                  filteredMosques={filteredMosques}
                  selectedId={selectedId}
                  routeTarget={routeTarget}
                  recenterSignal={recenterSignal}
                  onSelectMosque={setSelectedId}
                  onMosquesResult={handleGooglePlacesResult}
                  onSearchingChange={setSearching}
                  onSearchError={setSearchError}
                  onRouteInfoChange={setRouteInfo}
                  onRoutingChange={setRouting}
                  onSdkFailed={handleSdkFailed}
                />
              </GoogleMap>
            </APIProvider>
          ) : (
            <iframe
              key={embedMapSrc}
              title="Peta Google Maps Cari Masjid"
              src={embedMapSrc}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full w-full border-0"
            />
          )}

          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Pusatkan ke lokasi saya"
            className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-xl bg-white/95 px-2.5 py-1.5 text-[11px] font-extrabold shadow-md active:scale-95"
            style={{ color: NAVY }}
          >
            <LocateFixed size={14} strokeWidth={1.75} style={{ color: '#059669' }} />
            Lokasi Saya
          </button>
        </div>

        {/* Active Route Banner */}
        {(routeInfo || routing) && (
          <div
            className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-sm"
            style={{ backgroundColor: '#059669' }}
          >
            {routing ? (
              <Loader2 size={19} strokeWidth={1.75} className="animate-spin" />
            ) : routeInfo?.travelMode === 'walking' ? (
              <Footprints size={19} strokeWidth={1.75} />
            ) : (
              <Car size={19} strokeWidth={1.75} />
            )}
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
              <Loader2 size={13} strokeWidth={1.75} className="animate-spin" />
              Mencari…
            </span>
          )}
        </div>

        {/* Results List */}
        <div className="space-y-2.5">
          {searchError && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
              <span>{searchError}</span>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="shrink-0 rounded-lg bg-amber-900 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
              >
                Muat Ulang
              </button>
            </div>
          )}

          {!searching && !searchError && filteredMosques.length === 0 && (
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-xs font-bold" style={{ color: NAVY }}>
                Tidak ditemukan masjid dalam radius {radius / 1000} km
              </p>
              <p className="mt-1 text-[11px] text-gray-500">
                Coba perluas radius pencarian atau muat ulang daftar masjid.
              </p>
              <div className="mt-3 flex items-center justify-center gap-2">
                {radius < 10000 && (
                  <button
                    type="button"
                    onClick={() => setRadius(radius < 5000 ? 5000 : 10000)}
                    className="rounded-xl px-4 py-2 text-xs font-bold text-white active:scale-95"
                    style={{ backgroundColor: NAVY }}
                  >
                    Perluas ke {radius < 5000 ? '5 km' : '10 km'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRetryTick((t) => t + 1)}
                  className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-bold text-gray-700 active:scale-95"
                >
                  Muat Ulang
                </button>
              </div>
            </div>
          )}

          {filteredMosques.map((mosque) => {
            const isSelected = mosque.id === selectedId;
            const isRouting = routeTarget?.id === mosque.id;
            const mapsHref =
              mosque.googleMapsUri ??
              `https://www.google.com/maps/dir/?api=1&destination=${mosque.lat},${mosque.lng}&travelmode=${travelMode}`;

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
                    setRouteTarget(null);
                    setSelectedId(mosque.id);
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
                    <IconMasjid size={21} strokeWidth={1.65} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold" style={{ color: NAVY }}>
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
                      <MapPin size={12} strokeWidth={1.75} />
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
                    <Route size={15} strokeWidth={1.75} style={{ color: GOLD }} />
                    {isRouting ? 'Rute Ditampilkan' : 'Lihat Rute'}
                  </button>

                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold active:scale-[0.98]"
                    style={{ backgroundColor: '#EEF3F9', color: NAVY }}
                  >
                    <Navigation size={15} strokeWidth={1.75} />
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
