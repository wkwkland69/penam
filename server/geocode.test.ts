import test from 'node:test';
import assert from 'node:assert/strict';
import { createNominatimGeocoder, geocodeCandidates, normalizeAddress } from './geocode.ts';

test('alamat struk Indonesia dirapikan buat Nominatim', () => {
  assert.equal(
    normalizeAddress('Jl. Dr. Wahidin No.26, Kota Surakarta, Jawa Tengah, 57142'),
    'Jalan Dokter Wahidin, Surakarta, Jawa Tengah',
  );
  assert.equal(normalizeAddress('Jln Merdeka No. 12A RT 02/RW 05, Kab. Sleman'), 'Jalan Merdeka, Sleman');
});

test('kandidat query dari presisi ke kasar, kota ditandai perkiraan', () => {
  const candidates = geocodeCandidates('Selat Solo Tenda Biru, Jl. Dr. Wahidin No.26, Kota Surakarta, Jawa Tengah, 57142');
  assert.deepEqual(candidates.map((c) => c.q), [
    'Selat Solo Tenda Biru, Jalan Dokter Wahidin, Surakarta, Jawa Tengah',
    'Jalan Dokter Wahidin, Surakarta',
    'Selat Solo Tenda Biru, Surakarta',
    'Surakarta',
  ]);
  assert.equal(candidates.at(-1)!.approximate, true);
  assert.equal(candidates[0]!.approximate, false);
});

test('geocoder turun ke kandidat berikutnya dan cache hasilnya', async () => {
  const seen: string[] = [];
  const fakeFetch = (async (url: URL) => {
    const q = url.searchParams.get('q')!;
    seen.push(q);
    const rows = q === 'Jalan Dokter Wahidin, Surakarta'
      ? [{ lat: '-7.567', lon: '110.8057', display_name: 'Jalan Dokter Wahidin Sudiro Husodo, Surakarta' }]
      : [];
    return new Response(JSON.stringify(rows), { status: 200 });
  }) as unknown as typeof fetch;
  const geocode = createNominatimGeocoder({ fetchImpl: fakeFetch, minIntervalMs: 0 });
  const result = await geocode('Selat Solo Tenda Biru, Jl. Dr. Wahidin No.26, Kota Surakarta, Jawa Tengah, 57142');
  assert.equal(result?.lat, -7.567);
  assert.equal(result?.approximate, false);
  assert.equal(seen.length, 2);
  await geocode('Selat Solo Tenda Biru, Jl. Dr. Wahidin No.26, Kota Surakarta, Jawa Tengah, 57142');
  assert.equal(seen.length, 2);
});
