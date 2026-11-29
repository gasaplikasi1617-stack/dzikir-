interface ApiReq {
  query?: Record<string, string | string[] | undefined>;
}

interface ApiRes {
  status(code: number): ApiRes;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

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

export default async function handler(req: ApiReq, res: ApiRes) {
  const fromLat = Number(readParam(req.query?.fromLat));
  const fromLng = Number(readParam(req.query?.fromLng));
  const toLat = Number(readParam(req.query?.toLat));
  const toLng = Number(readParam(req.query?.toLng));
  const mode = readParam(req.query?.mode) === 'driving' ? 'driving' : 'walking';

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
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
        res.status(200).json({
          coordinates: coords.map(([lng, lat]) => [lat, lng]),
          distanceMeters: Math.round(
            route.distance ?? haversineMeters(fromLat, fromLng, toLat, toLng)
          ),
          durationSeconds: Math.round(route.duration ?? 60),
          source: 'osrm',
        });
        return;
      }
    } catch {
      // try next endpoint
    }
  }

  const dist = haversineMeters(fromLat, fromLng, toLat, toLng);
  const speedMps = mode === 'walking' ? 1.3 : 8.3;
  res.status(200).json({
    coordinates: [
      [fromLat, fromLng],
      [toLat, toLng],
    ],
    distanceMeters: dist,
    durationSeconds: Math.max(60, Math.round(dist / speedMps)),
    source: 'direct',
  });
}
