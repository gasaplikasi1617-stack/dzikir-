interface ApiRes {
  status(code: number): ApiRes;
  json(body: unknown): void;
}

export default async function handler(_req: unknown, res: ApiRes) {
  try {
    const upstream = await fetch('https://misykat.org/api/v1/dzikir/community', {
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const json = await upstream.json();
    res.status(200).json(json);
  } catch {
    res.status(200).json({
      success: true,
      data: { pagiDone: 0, petangDone: 0, activePagi: 0, activePetang: 0 },
    });
  }
}
