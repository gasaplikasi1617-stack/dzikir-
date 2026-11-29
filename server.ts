import dns from 'dns';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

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

  // Keyless nearby mosque search fallback powered by OpenStreetMap (Photon)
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
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.json({ mosques: cached.data });
      return;
    }

    try {
      const [masjidRes, mushollaRes, mosqueRes] = await Promise.allSettled([
        fetchPhotonQuery('masjid', lat, lng, radius),
        fetchPhotonQuery('musholla', lat, lng, radius),
        fetchPhotonQuery('mosque', lat, lng, radius),
      ]);

      const allFeatures: PhotonFeature[] = [
        ...(masjidRes.status === 'fulfilled' ? masjidRes.value : []),
        ...(mushollaRes.status === 'fulfilled' ? mushollaRes.value : []),
        ...(mosqueRes.status === 'fulfilled' ? mosqueRes.value : []),
      ];

      const seen = new Set<string>();
      const items: MosqueApiItem[] = [];

      for (const f of allFeatures) {
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const [fLng, fLat] = coords;
        if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;

        const props = f.properties ?? {};
        const name = (props.name ?? '').trim() || 'Masjid';
        const dedupKey = props.osm_id
          ? `${props.osm_type ?? 'n'}-${props.osm_id}`
          : `${fLat.toFixed(4)},${fLng.toFixed(4)}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        const distanceMeters = haversineMeters(lat, lng, fLat, fLng);
        if (distanceMeters > radius) continue;

        const lower = name.toLowerCase();
        const category: 'masjid' | 'musholla' =
          lower.includes('musholla') || lower.includes('mushola') || lower.includes('musalla') || lower.includes('surau') || lower.includes('langgar')
            ? 'musholla'
            : 'masjid';

        items.push({
          id: dedupKey,
          name,
          address: formatPhotonAddress(props),
          lat: fLat,
          lng: fLng,
          distanceMeters,
          category,
        });
      }

      items.sort((a, b) => a.distanceMeters - b.distanceMeters);
      const top = items.slice(0, 30);
      mosqueCache.set(cacheKey, { ts: Date.now(), data: top });
      res.json({ mosques: top });
    } catch {
      res.status(502).json({ error: 'Gagal memuat data masjid sekitar', mosques: [] });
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
