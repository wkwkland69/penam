import type { GeoResult } from '../shared/types';

export type GeocodeFn = (query: string) => Promise<GeoResult | null>;

/**
 * Rapikan alamat struk Indonesia biar kebaca Nominatim:
 * "Jl. Dr. Wahidin No.26, Kota Surakarta, Jawa Tengah, 57142"
 *   -> "Jalan Dokter Wahidin, Surakarta, Jawa Tengah"
 */
export function normalizeAddress(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\bJl(?:n)?\b\.?\s*/gi, 'Jalan ')
    .replace(/\bDr\.\s*/g, 'Dokter ')
    .replace(/\bIr\.\s*/g, 'Insinyur ')
    .replace(/\bH\.\s*/g, 'Haji ')
    .replace(/\bNo\.?\s*\d+[A-Za-z]?(?:\s*[-/]\s*\d+)?/gi, '')
    .replace(/\b(?:Kota|Kabupaten|Kab\.)\s+/gi, '')
    .replace(/\bRT\.?\s*\d+\s*\/?\s*(?:RW\.?\s*\d+)?/gi, '')
    .replace(/\b\d{5}\b/g, '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

/** Kandidat query dari yang paling presisi ke yang paling kasar (kota doang). */
export function geocodeCandidates(query: string): { q: string; approximate: boolean }[] {
  const normalized = normalizeAddress(query);
  const parts = normalized.split(', ').filter(Boolean);
  const out: { q: string; approximate: boolean }[] = [];
  const push = (q: string, approximate: boolean) => {
    if (q && !out.some((c) => c.q === q)) out.push({ q, approximate });
  };
  push(normalized, false);
  const streetIdx = parts.findIndex((part) => /^Jalan\b/i.test(part));
  if (streetIdx >= 0 && parts[streetIdx + 1]) {
    push(`${parts[streetIdx]}, ${parts[streetIdx + 1]}`, false);
  }
  // Nama tempat + kota (alamat sering ga ada, cuma nama warung).
  if (parts.length >= 2) push(`${parts[0]}, ${parts[parts.length - 2]}`, false);
  // Paling kasar: kota/kabupaten. Ditandai perkiraan.
  const city = parts.length >= 2 ? parts[parts.length - 2]! : parts[0];
  if (city) push(city, true);
  return out;
}

interface NominatimRow {
  lat: string;
  lon: string;
  display_name: string;
}

export function createNominatimGeocoder({
  baseUrl = 'https://nominatim.openstreetmap.org',
  fetchImpl = fetch,
  minIntervalMs = 1100,
  cacheSize = 500,
}: {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  cacheSize?: number;
} = {}): GeocodeFn {
  const cache = new Map<string, GeoResult | null>();
  // Nominatim minta maksimal 1 request/detik: antre satu-satu.
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;

  async function search(q: string): Promise<NominatimRow | null> {
    const run = queue.then(async () => {
      const wait = last + minIntervalMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const url = new URL('/search', baseUrl);
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '1');
      url.searchParams.set('countrycodes', 'id');
      url.searchParams.set('accept-language', 'id');
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': 'penam-splitbill/1.0' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
      const rows = (await res.json()) as NominatimRow[];
      return rows[0] ?? null;
    });
    queue = run.catch(() => undefined);
    return run;
  }

  return async (query: string) => {
    const key = query.trim().toLowerCase();
    if (!key) return null;
    if (cache.has(key)) return cache.get(key)!;
    let result: GeoResult | null = null;
    for (const candidate of geocodeCandidates(query)) {
      const row = await search(candidate.q);
      if (!row) continue;
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      result = { lat, lng, label: row.display_name, approximate: candidate.approximate };
      break;
    }
    cache.set(key, result);
    if (cache.size > cacheSize) cache.delete(cache.keys().next().value!);
    return result;
  };
}
