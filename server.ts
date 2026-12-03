import dns from 'dns';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { handleOwnerAnalyticsRequest } from './api/_analyticsCore';

// Ensure Node fetch prefers IPv4 in Cloud Run so external OSM/OSRM calls never stall on IPv6
dns.setDefaultResultOrder('ipv4first');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface MosqueApiItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  category: 'masjid' | 'musholla';
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    locality?: string;
    city?: string;
    county?: string;
    state?: string;
  };
}

const mosqueCache = new Map<string, { ts: number; data: MosqueApiItem[] }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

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

function formatPhotonAddress(p: NonNullable<PhotonFeature['properties']>): string {
  const streetPart = [p.street, p.housenumber].filter(Boolean).join(' ').trim();
  const areaPart = p.district || p.locality || '';
  const cityPart = p.city || p.county || p.state || '';
  const parts = [streetPart, areaPart, cityPart].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Alamat tersedia di peta';
}

async function fetchPhotonQuery(
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<PhotonFeature[]> {
  const latDelta = Math.max(0.015, (radiusMeters / 111320) * 1.35);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lngDelta = Math.max(0.015, (radiusMeters / (111320 * cosLat)) * 1.35);
  const bbox = `${(lng - lngDelta).toFixed(5)},${(lat - latDelta).toFixed(5)},${(
    lng + lngDelta
  ).toFixed(5)},${(lat + latDelta).toFixed(5)}`;

  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}` +
    `&osm_tag=amenity:place_of_worship` +
    `&bbox=${bbox}&lat=${lat}&lon=${lng}&limit=30`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { features?: PhotonFeature[] };
  return Array.isArray(json.features) ? json.features : [];
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.use(express.json());

  // Proxy live community stats from Misykat without CORS issues
  app.get('/api/v1/dzikir/community', async (_req, res) => {
    try {
      const upstream = await fetch('https://misykat.org/api/v1/dzikir/community', {
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
      const json = await upstream.json();
      res.json(json);
    } catch {
      res.json({
        success: true,
        data: { pagiDone: 0, petangDone: 0, activePagi: 0, activePetang: 0 },
      });
    }
  });

  // Proxy dzikir audio / YouTube manifest from Misykat
  app.get('/api/v1/dzikir-audio', async (_req, res) => {
    try {
      const upstream = await fetch('https://misykat.org/api/v1/dzikir-audio', {
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
      const json = await upstream.json();
      res.json(json);
    } catch {
      res.json({
        success: false,
        data: { available: {}, videos: {}, youtube: {} },
      });
    }
  });

  // Provide Maps API key from server environment when available
  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ apiKey });
  });

  // Reverse geocode coordinates into clean Indonesian city/regency name
  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Koordinat tidak valid', name: '' });
      return;
    }

    const cleanPlace = (raw?: string) =>
      (raw ?? '')
        .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();

    const [nomResult, bdcResult] = await Promise.allSettled([
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=10&accept-language=id`,
        {
          headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
          signal: AbortSignal.timeout(3500),
        }
      ).then(async (r) => (r.ok ? ((await r.json()) as { address?: Record<string, string> }) : null)),
      fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`,
        { signal: AbortSignal.timeout(3500) }
      ).then(async (r) =>
        r.ok
          ? ((await r.json()) as {
              city?: string;
              locality?: string;
              principalSubdivision?: string;
            })
          : null
      ),
    ]);

    let name = '';
    if (nomResult.status === 'fulfilled' && nomResult.value?.address) {
      const addr = nomResult.value.address;
      const rawCity = cleanPlace(addr.city || addr.town || addr.municipality || addr.county);
      if (/^daerah khusus ibukota jakarta$/i.test(rawCity)) {
        name = cleanPlace(addr.city_district || addr.state_district || 'Jakarta') || 'Jakarta';
      } else {
        name =
          rawCity ||
          cleanPlace(addr.state_district || addr.city_district || addr.suburb || addr.village);
      }
    }

    if (!name && bdcResult.status === 'fulfilled' && bdcResult.value) {
      name = cleanPlace(
        bdcResult.value.city || bdcResult.value.locality || bdcResult.value.principalSubdivision
      );
    }
    if (/^daerah khusus ibukota jakarta$/i.test(name)) {
      name = 'Jakarta';
    }

    res.json({ name, lat, lng });
  });

  // Nearby mosque search: uses Google Places API (New) when available, with OSM Overpass/Nominatim/Photon fallback
  app.get('/api/nearby-mosques', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawRadius = Number(req.query.radius);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Koordinat tidak valid', mosques: [] });
      return;
    }
    const radius = Math.min(20000, Math.max(500, Number.isFinite(rawRadius) ? rawRadius : 3000));
    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${radius}`;
    const cached = mosqueCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data.length > 0) {
      res.json({ mosques: cached.data });
      return;
    }

    const classify = (name: string): 'masjid' | 'musholla' => {
      const lower = name.toLowerCase();
      return lower.includes('musholla') ||
        lower.includes('mushola') ||
        lower.includes('musalla') ||
        lower.includes('surau') ||
        lower.includes('langgar')
        ? 'musholla'
        : 'masjid';
    };

    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';

    // 1. Try Google Places API (New) server-side first
    if (apiKey) {
      try {
        const gRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri',
          },
          body: JSON.stringify({
            includedTypes: ['mosque'],
            rankPreference: 'DISTANCE',
            languageCode: 'id',
            maxResultCount: 20,
            locationRestriction: {
              circle: { center: { latitude: lat, longitude: lng }, radius },
            },
          }),
          signal: AbortSignal.timeout(5500),
        });

        if (gRes.ok) {
          const gJson = (await gRes.json()) as {
            places?: Array<{
              id?: string;
              displayName?: { text?: string };
              formattedAddress?: string;
              location?: { latitude?: number; longitude?: number };
              googleMapsUri?: string;
            }>;
          };

          const googleItems: (MosqueApiItem & { googleMapsUri?: string })[] = [];
          for (const p of gJson.places ?? []) {
            const pLat = p.location?.latitude;
            const pLng = p.location?.longitude;
            if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
            const name = (p.displayName?.text ?? '').trim() || 'Masjid';
            googleItems.push({
              id: p.id || `${pLat.toFixed(5)},${pLng.toFixed(5)}`,
              name,
              address: p.formattedAddress || 'Alamat tersedia di peta',
              lat: pLat,
              lng: pLng,
              distanceMeters: haversineMeters(lat, lng, pLat, pLng),
              category: classify(name),
              ...(p.googleMapsUri ? { googleMapsUri: p.googleMapsUri } : {}),
            });
          }

          if (googleItems.length > 0) {
            const mosqueRe =
              /(masjid|mesjid|mushol+a|musal+a|mushalla|mosque|surau|langgar|jami|baitul|nurul|darul|islamic|istqlal|istiqlal|agung|al[- ]|ar[- ]|as[- ]|at[- ]|an[- ]|ash[- ])/i;
            const cleanGoogle = googleItems.filter((item) => mosqueRe.test(item.name));
            const finalGoogle = cleanGoogle.length >= 3 ? cleanGoogle : googleItems;
            finalGoogle.sort((a, b) => a.distanceMeters - b.distanceMeters);
            mosqueCache.set(cacheKey, { ts: Date.now(), data: finalGoogle });
            res.json({ mosques: finalGoogle });
            return;
          }
        }
      } catch {
        // proceed to OSM fallback
      }
    }

    // 2. Multi-source OpenStreetMap fallback (Overpass mirrors + Photon + Nominatim)
    const latDelta = Math.max(0.015, (radius / 111320) * 1.35);
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const lngDelta = Math.max(0.015, (radius / (111320 * cosLat)) * 1.35);
    const viewbox = `${(lng - lngDelta).toFixed(5)},${(lat + latDelta).toFixed(5)},${(
      lng + lngDelta
    ).toFixed(5)},${(lat - latDelta).toFixed(5)}`;

    const overpassQuery = `[out:json][timeout:6];(node["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng});way["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng}););out center 30;`;

    const fetchOverpass = async (endpoint: string): Promise<MosqueApiItem[]> => {
      const ov = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'PengingatDzikirPWA/1.0',
        },
        body: 'data=' + encodeURIComponent(overpassQuery),
        signal: AbortSignal.timeout(5500),
      });
      if (!ov.ok) return [];
      const json = (await ov.json()) as {
        elements?: Array<{
          id?: number;
          type?: string;
          lat?: number;
          lon?: number;
          center?: { lat?: number; lon?: number };
          tags?: Record<string, string>;
        }>;
      };
      const out: MosqueApiItem[] = [];
      for (const el of json.elements ?? []) {
        const eLat = el.lat ?? el.center?.lat;
        const eLng = el.lon ?? el.center?.lon;
        if (typeof eLat !== 'number' || typeof eLng !== 'number') continue;
        const name = (el.tags?.name ?? '').trim() || 'Masjid';
        const addr =
          [el.tags?.['addr:street'], el.tags?.['addr:suburb'], el.tags?.['addr:city']]
            .filter(Boolean)
            .join(', ') || 'Alamat tersedia di peta';
        out.push({
          id: `ov-${el.type ?? 'n'}-${el.id ?? `${eLat},${eLng}`}`,
          name,
          address: addr,
          lat: eLat,
          lng: eLng,
          distanceMeters: haversineMeters(lat, lng, eLat, eLng),
          category: classify(name),
        });
      }
      return out;
    };

    const fetchNominatimMosques = async (query: string): Promise<MosqueApiItem[]> => {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          query
        )}&bounded=1&limit=25&viewbox=${viewbox}&accept-language=id`,
        {
          headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!r.ok) return [];
      const rows = (await r.json()) as Array<{
        place_id?: number;
        name?: string;
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      const out: MosqueApiItem[] = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        const rLat = Number(row.lat);
        const rLng = Number(row.lon);
        if (!Number.isFinite(rLat) || !Number.isFinite(rLng)) continue;
        const dist = haversineMeters(lat, lng, rLat, rLng);
        if (dist > radius) continue;
        const name = (row.name || row.display_name?.split(',')[0] || 'Masjid').trim();
        out.push({
          id: `nom-${row.place_id ?? `${rLat},${rLng}`}`,
          name,
          address: row.display_name || 'Alamat tersedia di peta',
          lat: rLat,
          lng: rLng,
          distanceMeters: dist,
          category: classify(name),
        });
      }
      return out;
    };

    const mosqueNameRe =
      /(masjid|mesjid|mushol+a|musal+a|mushalla|mosque|surau|langgar|jami|baitul|nurul|darul|islamic|istiqlal|\b(al|ar|as|at|an|ash)[- ])/i;

    const fetchArcGisMosques = async (singleLine?: string): Promise<MosqueApiItem[]> => {
      const params = new URLSearchParams({
        f: 'json',
        category: 'Mosque',
        location: `${lng},${lat}`,
        maxLocations: '30',
        outFields: 'PlaceName,Place_addr,Type',
      });
      if (singleLine) params.set('singleLine', singleLine);

      const r = await fetch(
        `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!r.ok) return [];
      const json = (await r.json()) as {
        candidates?: Array<{
          address?: string;
          location?: { x?: number; y?: number };
          attributes?: { PlaceName?: string; Place_addr?: string };
        }>;
      };
      const out: MosqueApiItem[] = [];
      for (const c of json.candidates ?? []) {
        const pLat = c.location?.y;
        const pLng = c.location?.x;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
        const dist = haversineMeters(lat, lng, pLat, pLng);
        if (dist > radius) continue;
        const name = (c.attributes?.PlaceName || c.address || 'Masjid').trim();
        if (!mosqueNameRe.test(name)) continue;
        out.push({
          id: `arc-${pLat.toFixed(5)},${pLng.toFixed(5)}`,
          name,
          address: c.attributes?.Place_addr || 'Alamat tersedia di peta',
          lat: pLat,
          lng: pLng,
          distanceMeters: dist,
          category: classify(name),
        });
      }
      return out;
    };

    try {
      const settled = await Promise.allSettled([
        fetchOverpass('https://overpass.kumi.systems/api/interpreter'),
        fetchOverpass('https://overpass-api.de/api/interpreter'),
        fetchPhotonQuery('masjid', lat, lng, radius),
        fetchPhotonQuery('musholla', lat, lng, radius),
        fetchNominatimMosques('masjid'),
        fetchArcGisMosques(),
        fetchArcGisMosques('masjid'),
      ]);

      const combined: MosqueApiItem[] = [];
      const pushFeatureList = (features: PhotonFeature[]) => {
        for (const f of features) {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const [fLng, fLat] = coords;
          if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;
          const dist = haversineMeters(lat, lng, fLat, fLng);
          if (dist > radius) continue;
          const props = f.properties ?? {};
          const name = (props.name ?? '').trim() || 'Masjid';
          combined.push({
            id: props.osm_id
              ? `${props.osm_type ?? 'n'}-${props.osm_id}`
              : `${fLat.toFixed(4)},${fLng.toFixed(4)}`,
            name,
            address: formatPhotonAddress(props),
            lat: fLat,
            lng: fLng,
            distanceMeters: dist,
            category: classify(name),
          });
        }
      };

      if (settled[0].status === 'fulfilled') combined.push(...settled[0].value);
      if (settled[1].status === 'fulfilled') combined.push(...settled[1].value);
      if (settled[2].status === 'fulfilled') pushFeatureList(settled[2].value);
      if (settled[3].status === 'fulfilled') pushFeatureList(settled[3].value);
      if (settled[4].status === 'fulfilled') combined.push(...settled[4].value);
      if (settled[5].status === 'fulfilled') combined.push(...settled[5].value);
      if (settled[6].status === 'fulfilled') combined.push(...settled[6].value);

      const isGenericName = (n: string) =>
        /^(masjid|mesjid|mushol+a|musal+a|mushalla|mosque)$/i.test(n.trim());
      const byCoord = new Map<string, MosqueApiItem>();
      for (const item of combined) {
        const coordKey = `${item.lat.toFixed(4)},${item.lng.toFixed(4)}`;
        const existing = byCoord.get(coordKey);
        if (!existing) {
          byCoord.set(coordKey, item);
          continue;
        }
        const exGen = isGenericName(existing.name);
        const nxGen = isGenericName(item.name);
        if (
          (exGen && !nxGen) ||
          (exGen === nxGen &&
            existing.address === 'Alamat tersedia di peta' &&
            item.address !== 'Alamat tersedia di peta')
        ) {
          byCoord.set(coordKey, item);
        }
      }
      const items = Array.from(byCoord.values());

      items.sort((a, b) => a.distanceMeters - b.distanceMeters);
      const top = items.slice(0, 30);
      if (top.length > 0) {
        mosqueCache.set(cacheKey, { ts: Date.now(), data: top });
      }
      res.json({ mosques: top });
    } catch {
      res.json({ mosques: [] });
    }
  });

  // Keyless routing powered by OSRM (OpenStreetMap)
  app.get('/api/route', async (req, res) => {
    const fromLat = Number(req.query.fromLat);
    const fromLng = Number(req.query.fromLng);
    const toLat = Number(req.query.toLat);
    const toLng = Number(req.query.toLng);
    const mode = req.query.mode === 'driving' ? 'driving' : 'walking';

    if (
      !Number.isFinite(fromLat) ||
      !Number.isFinite(fromLng) ||
      !Number.isFinite(toLat) ||
      !Number.isFinite(toLng)
    ) {
      res.status(400).json({ error: 'Koordinat rute tidak valid' });
      return;
    }

    const endpoints =
      mode === 'walking'
        ? [
            `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
            `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
          ]
        : [
            `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
          ];

    for (const url of endpoints) {
      try {
        const upstream = await fetch(url, {
          headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (!upstream.ok) continue;
        const json = (await upstream.json()) as {
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };
        const route = json.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (route && Array.isArray(coords) && coords.length > 0) {
          res.json({
            coordinates: coords.map(([lng, lat]) => [lat, lng]),
            distanceMeters: Math.round(route.distance ?? haversineMeters(fromLat, fromLng, toLat, toLng)),
            durationSeconds: Math.round(route.duration ?? 60),
            source: 'osrm',
          });
          return;
        }
      } catch {
        // try next endpoint
      }
    }

    // Fallback geodesic straight line + estimated speed
    const dist = haversineMeters(fromLat, fromLng, toLat, toLng);
    const speedMps = mode === 'walking' ? 1.3 : 8.3;
    res.json({
      coordinates: [
        [fromLat, fromLng],
        [toLat, toLng],
      ],
      distanceMeters: dist,
      durationSeconds: Math.max(60, Math.round(dist / speedMps)),
      source: 'direct',
    });
  });

  // Al-Qur'an complete API proxy (114 surahs, ayat, audio murottal, Kemenag tafsir)
  const quranCache = new Map<string, { ts: number; payload: unknown }>();
  const QURAN_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

  app.get('/api/quran/surah', async (req, res) => {
    const numRaw = typeof req.query.number === 'string' ? req.query.number.trim() : '';
    const wantTafsir = req.query.tafsir === '1';
    const cacheKey = `${numRaw || 'list'}:${wantTafsir ? 't' : 'd'}`;
    const hit = quranCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < QURAN_CACHE_TTL_MS) {
      res.json(hit.payload);
      return;
    }

    const fetchJson = async <T,>(url: string, timeoutMs = 6500): Promise<T | null> => {
      try {
        const r = await fetch(url, {
          headers: { Accept: 'application/json', 'User-Agent': 'PengingatDzikirPWA/1.0' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!r.ok) return null;
        return (await r.json()) as T;
      } catch {
        return null;
      }
    };

    if (!numRaw) {
      const eq = await fetchJson<{ data?: unknown[] }>('https://equran.id/api/v2/surat');
      if (eq && Array.isArray(eq.data) && eq.data.length > 0) {
        const payload = { provider: 'equran', data: eq.data };
        quranCache.set(cacheKey, { ts: Date.now(), payload });
        res.json(payload);
        return;
      }
      const gading = await fetchJson<{
        data?: Array<{
          number?: number;
          numberOfVerses?: number;
          name?: { short?: string; transliteration?: { id?: string }; translation?: { id?: string } };
          revelation?: { id?: string };
          tafsir?: { id?: string };
        }>;
      }>('https://api.quran.gading.dev/surah');
      if (gading && Array.isArray(gading.data) && gading.data.length > 0) {
        const payload = {
          provider: 'gading',
          data: gading.data.map((s) => ({
            nomor: s.number ?? 0,
            nama: s.name?.short ?? '',
            namaLatin: s.name?.transliteration?.id ?? '',
            jumlahAyat: s.numberOfVerses ?? 0,
            tempatTurun: s.revelation?.id ?? '',
            arti: s.name?.translation?.id ?? '',
            deskripsi: s.tafsir?.id ?? '',
            audioFull: {},
          })),
        };
        quranCache.set(cacheKey, { ts: Date.now(), payload });
        res.json(payload);
        return;
      }
      res.status(502).json({ error: 'Gagal memuat daftar surah Al-Qur’an', data: [] });
      return;
    }

    const surahNum = Number(numRaw);
    if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
      res.status(400).json({ error: 'Nomor surah harus antara 1 sampai 114' });
      return;
    }

    if (wantTafsir) {
      const eqTafsir = await fetchJson<{ data?: unknown }>(
        `https://equran.id/api/v2/tafsir/${surahNum}`
      );
      if (eqTafsir?.data) {
        const payload = { provider: 'equran', data: eqTafsir.data };
        quranCache.set(cacheKey, { ts: Date.now(), payload });
        res.json(payload);
        return;
      }
      res.status(502).json({ error: 'Tafsir belum tersedia saat ini' });
      return;
    }

    const eqDetail = await fetchJson<{ data?: Record<string, unknown> }>(
      `https://equran.id/api/v2/surat/${surahNum}`
    );
    if (eqDetail?.data && Array.isArray((eqDetail.data as { ayat?: unknown[] }).ayat)) {
      const payload = { provider: 'equran', data: eqDetail.data };
      quranCache.set(cacheKey, { ts: Date.now(), payload });
      res.json(payload);
      return;
    }

    const gDetail = await fetchJson<{
      data?: {
        number?: number;
        numberOfVerses?: number;
        name?: { short?: string; transliteration?: { id?: string }; translation?: { id?: string } };
        revelation?: { id?: string };
        tafsir?: { id?: string };
        verses?: Array<{
          number?: { inSurah?: number };
          text?: { arab?: string; transliteration?: { en?: string } };
          translation?: { id?: string };
          audio?: { primary?: string };
        }>;
      };
    }>(`https://api.quran.gading.dev/surah/${surahNum}`);

    const s = gDetail?.data;
    const verses = s?.verses;
    if (s && Array.isArray(verses)) {
      const payload = {
        provider: 'gading',
        data: {
          nomor: s.number ?? surahNum,
          nama: s.name?.short ?? '',
          namaLatin: s.name?.transliteration?.id ?? `Surah ${surahNum}`,
          jumlahAyat: s.numberOfVerses ?? verses.length,
          tempatTurun: s.revelation?.id ?? '',
          arti: s.name?.translation?.id ?? '',
          deskripsi: s.tafsir?.id ?? '',
          audioFull: {},
          ayat: verses.map((v) => ({
            nomorAyat: v.number?.inSurah ?? 0,
            teksArab: v.text?.arab ?? '',
            teksLatin: v.text?.transliteration?.en ?? '',
            teksIndonesia: v.translation?.id ?? '',
            audio: (v.audio?.primary ? { '05': v.audio.primary } : {}) as Record<string, string>,
          })),
        },
      };
      quranCache.set(cacheKey, { ts: Date.now(), payload });
      res.json(payload);
      return;
    }

    res.status(502).json({ error: 'Gagal memuat detail surah Al-Qur’an' });
  });

  // Hidden visitor counter & Owner-only analytics API (shared with Vercel /api/owner-analytics)
  app.all('/api/owner-analytics', async (req, res) => {
    await handleOwnerAnalyticsRequest(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
