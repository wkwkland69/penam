/**
 * Ambil koordinat GPS dari EXIF foto JPEG (kalau HP nyimpen lokasi di foto).
 * Harus dibaca dari file ASLI: begitu digambar ulang ke canvas, EXIF hilang.
 * Return null kalau bukan JPEG, ga ada EXIF, atau ga ada GPS.
 */
export async function readJpegGps(file: Blob): Promise<{ lat: number; lng: number } | null> {
  // EXIF selalu di awal file; 256KB lebih dari cukup.
  const buffer = await file.slice(0, 256 * 1024).arrayBuffer();
  return parseJpegGps(new DataView(buffer));
}

export function parseJpegGps(view: DataView): { lat: number; lng: number } | null {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    const size = view.getUint16(offset + 2);
    if ((marker & 0xff00) !== 0xff00 || size < 2) return null;
    // APP1 dengan header "Exif\0\0"
    if (marker === 0xffe1 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966) {
      return parseTiffGps(view, offset + 10);
    }
    if (marker === 0xffda) return null; // mulai data gambar, EXIF ga ada
    offset += 2 + size;
  }
  return null;
}

function parseTiffGps(view: DataView, tiff: number): { lat: number; lng: number } | null {
  if (tiff + 8 > view.byteLength) return null;
  const little = view.getUint16(tiff) === 0x4949;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  const ifd0 = tiff + u32(tiff + 4);
  const gpsPointer = findTag(view, ifd0, 0x8825, u16, u32);
  if (gpsPointer == null) return null;
  const gpsIfd = tiff + u32(gpsPointer + 8);
  if (gpsIfd + 2 > view.byteLength) return null;

  const tags = new Map<number, number>();
  const count = u16(gpsIfd);
  for (let i = 0; i < count; i += 1) {
    const entry = gpsIfd + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    tags.set(u16(entry), entry);
  }
  const ref = (tag: number) => {
    const entry = tags.get(tag);
    return entry == null ? '' : String.fromCharCode(view.getUint8(entry + 8));
  };
  const dms = (tag: number) => {
    const entry = tags.get(tag);
    if (entry == null || u16(entry + 2) !== 5 || u32(entry + 4) < 3) return null;
    const at = tiff + u32(entry + 8);
    if (at + 24 > view.byteLength) return null;
    const rational = (k: number) => {
      const den = u32(at + k * 8 + 4);
      return den === 0 ? 0 : u32(at + k * 8) / den;
    };
    return rational(0) + rational(1) / 60 + rational(2) / 3600;
  };
  const lat = dms(0x0002);
  const lng = dms(0x0004);
  if (lat == null || lng == null || (lat === 0 && lng === 0)) return null;
  const signedLat = ref(0x0001) === 'S' ? -lat : lat;
  const signedLng = ref(0x0003) === 'W' ? -lng : lng;
  if (Math.abs(signedLat) > 90 || Math.abs(signedLng) > 180) return null;
  return { lat: signedLat, lng: signedLng };
}

function findTag(
  view: DataView,
  ifd: number,
  tag: number,
  u16: (at: number) => number,
  _u32: (at: number) => number,
): number | null {
  if (ifd + 2 > view.byteLength) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > view.byteLength) return null;
    if (u16(entry) === tag) return entry;
  }
  return null;
}
