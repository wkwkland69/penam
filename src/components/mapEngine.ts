// Dimuat lazy (dynamic import) supaya MapLibre (~300KB gzip) + CSS-nya cuma
// diunduh kalau ada peta yang ditampilkan.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// MapLibre v6 butuh alamat file worker-nya; biar Vite yang kasih URL hasil build.
maplibregl.setWorkerUrl(workerUrl);

export default maplibregl;
