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

function cleanPlace(raw?: string): string {
  return (raw ?? '')
    .replace(/^(Kota|Kabupaten|Kab\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const lat = Number(readParam(req.query?.lat));
  const lng = Number(readParam(req.query?.lng));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Koordinat tidak valid', name: '' });
    return;
  }

  const [nomResult, bdcResult] = await Promise.allSettled([
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=10&accept-language=id`,
      {
        headers: { 'User-Agent': 'PengingatDzikirPWA/1.0' },
        signal: AbortSignal.timeout(4000),
      }
    ).then(async (r) => (r.ok ? ((await r.json()) as { address?: Record<string, string> }) : null)),
    fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`,
      { signal: AbortSignal.timeout(4000) }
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

  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json({ name, lat, lng });
}
