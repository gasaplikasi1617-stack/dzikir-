interface ApiReq {
  query?: Record<string, string | string[] | undefined>;
}

interface ApiRes {
  status(code: number): ApiRes;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

interface MosqueApiItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  category: 'masjid' | 'musholla';
  googleMapsUri?: string;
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

const MOSQUE_NAME_RE =
  /(masjid|mesjid|mushol+a|musal+a|mushalla|mosque|surau|langgar|jami|baitul|nurul|darul|islamic|istiqlal|\b(al|ar|as|at|an|ash)[- ])/i;

function isGenericName(name: string): boolean {
  return /^(masjid|mesjid|mushol+a|musal+a|mushalla|mosque)$/i.test(name.trim());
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

function classify(name: string): 'masjid' | 'musholla' {
  const lower = name.toLowerCase();
  return lower.includes('musholla') ||
    lower.includes('mushola') ||
    lower.includes('musalla') ||
    lower.includes('surau') ||
    lower.includes('langgar')
    ? 'musholla'
    : 'masjid';
}

function formatPhotonAddress(p: NonNullable<PhotonFeature['properties']>): string {
  const streetPart = [p.street, p.housenumber].filter(Boolean).join(' ').trim();
  const areaPart = p.district || p.locality || '';
  const cityPart = p.city || p.county || p.state || '';
  const parts = [streetPart, areaPart, cityPart].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Alamat tersedia di peta';
}

function mergeMosqueItems(lists: MosqueApiItem[][], limit = 30): MosqueApiItem[] {
  const byCoord = new Map<string, MosqueApiItem>();
  for (const list of lists) {
    for (const item of list) {
      const key = `${item.lat.toFixed(4)},${item.lng.toFixed(4)}`;
      const existing = byCoord.get(key);
      if (!existing) {
        byCoord.set(key, item);
        continue;
      }
      const existingGeneric = isGenericName(existing.name);
      const nextGeneric = isGenericName(item.name);
      if (
        (existingGeneric && !nextGeneric) ||
        (existingGeneric === nextGeneric &&
          existing.address === 'Alamat tersedia di peta' &&
          item.address !== 'Alamat tersedia di peta')
      ) {
        byCoord.set(key, item);
      }
    }
  }
  const items = Array.from(byCoord.values());
  items.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return items.slice(0, limit);
}

async function fetchPhotonQuery(
  query: string,
  lat: number,
  lng: number,
  radiusMeters: number,
  withTag: boolean
): Promise<MosqueApiItem[]> {
  const latDelta = Math.max(0.015, (radiusMeters / 111320) * 1.35);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lngDelta = Math.max(0.015, (radiusMeters / (111320 * cosLat)) * 1.35);
  const bbox = `${(lng - lngDelta).toFixed(5)},${(lat - latDelta).toFixed(5)},${(
    lng + lngDelta
  ).toFixed(5)},${(lat + latDelta).toFixed(5)}`;

  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}` +
    (withTag ? `&osm_tag=amenity:place_of_worship&bbox=${bbox}` : '') +
    `&lat=${lat}&lon=${lng}&limit=30`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { features?: PhotonFeature[] };
  const out: MosqueApiItem[] = [];
  for (const f of json.features ?? []) {
    const coords = f.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const [fLng, fLat] = coords;
    if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;
    const dist = haversineMeters(lat, lng, fLat, fLng);
    if (dist > radiusMeters) continue;
    const props = f.properties ?? {};
    const name = (props.name ?? '').trim() || 'Masjid';
    if (!withTag && !MOSQUE_NAME_RE.test(name)) continue;
    out.push({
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
  return out;
}

async function fetchArcGisMosques(
  lat: number,
  lng: number,
  radiusMeters: number,
  singleLine?: string
): Promise<MosqueApiItem[]> {
  const params = new URLSearchParams({
    f: 'json',
    category: 'Mosque',
    location: `${lng},${lat}`,
    maxLocations: '30',
    outFields: 'PlaceName,Place_addr,Type',
  });
  if (singleLine) params.set('singleLine', singleLine);

  const res = await fetch(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
    { signal: AbortSignal.timeout(4000) }
  );
  if (!res.ok) return [];
  const json = (await res.json()) as {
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
    if (dist > radiusMeters) continue;
    const name = (c.attributes?.PlaceName || c.address || 'Masjid').trim();
    if (!MOSQUE_NAME_RE.test(name)) continue;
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
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const lat = Number(readParam(req.query?.lat));
  const lng = Number(readParam(req.query?.lng));
  const rawRadius = Number(readParam(req.query?.radius));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Koordinat tidak valid', mosques: [] });
    return;
  }

  const radius = Math.min(20000, Math.max(500, Number.isFinite(rawRadius) ? rawRadius : 3000));
  const apiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';

  // 1. Try Google Places API (New) when configured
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
        signal: AbortSignal.timeout(4000),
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

        const googleItems: MosqueApiItem[] = [];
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
          const cleanGoogle = googleItems.filter((item) => MOSQUE_NAME_RE.test(item.name));
          const finalGoogle = cleanGoogle.length >= 3 ? cleanGoogle : googleItems;
          finalGoogle.sort((a, b) => a.distanceMeters - b.distanceMeters);
          res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
          res.status(200).json({ mosques: finalGoogle });
          return;
        }
      }
    } catch {
      // proceed to multi-source fallback
    }
  }

  // 2. Multi-source fallback (Overpass + Photon + ArcGIS) with fast 3.5-4s timeout budget
  const overpassQuery = `[out:json][timeout:4];(node["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng});way["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${lat},${lng}););out center 30;`;

  const fetchOverpass = async (endpoint: string): Promise<MosqueApiItem[]> => {
    const ov = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': 'PengingatDzikirPWA/1.0',
      },
      body: 'data=' + encodeURIComponent(overpassQuery),
      signal: AbortSignal.timeout(3500),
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

  try {
    const settled = await Promise.allSettled([
      fetchOverpass('https://overpass.kumi.systems/api/interpreter'),
      fetchOverpass('https://overpass-api.de/api/interpreter'),
      fetchPhotonQuery('masjid', lat, lng, radius, true),
      fetchPhotonQuery('musholla', lat, lng, radius, true),
      fetchPhotonQuery('masjid', lat, lng, radius, false),
      fetchArcGisMosques(lat, lng, radius),
      fetchArcGisMosques(lat, lng, radius, 'masjid'),
    ]);

    const lists = settled
      .filter((s): s is PromiseFulfilledResult<MosqueApiItem[]> => s.status === 'fulfilled')
      .map((s) => s.value);

    const top = mergeMosqueItems(lists, 30);
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json({ mosques: top });
  } catch {
    res.status(200).json({ mosques: [] });
  }
}
