import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, MapPin } from 'lucide-react';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { ButtonLink } from '@/components/motion/button';

// Basemap gratis tanpa API key (CARTO Positron, data OpenStreetMap).
// Pendekatan sama dengan mapcn (mapcn.dev) di 21st.dev: MapLibre + CARTO.
const STYLE_URL = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
// Titik awal kamera sebelum "terbang" ke lokasi: Indonesia dari jauh.
const OVERVIEW = { center: [117.5, -2.5] as [number, number], zoom: 3.4 };

let preloaded = false;
/**
 * Mulai unduh MapLibre + style peta lebih awal (misal waktu JARVIS lagi baca),
 * biar pas peta muncul animasinya langsung jalan tanpa nunggu download.
 */
export function preloadMap(): void {
  if (preloaded) return;
  preloaded = true;
  void import('./mapEngine').catch(() => {
    preloaded = false;
  });
  void fetch(STYLE_URL, { mode: 'cors' }).catch(() => undefined);
}

interface Props {
  lat: number;
  lng: number;
  /** Nama tempat yang muncul di label bawah peta. */
  label?: string | null;
  /** Sumber lokasi buat keterangan kecil ("dari foto", dst). */
  caption?: string | null;
  /** true = cuma ketemu kotanya; zoom lebih jauh & pin tanpa denyut. */
  approximate?: boolean;
  className?: string;
  /** Lama kamera terbang ke titik, ms. */
  flyDurationMs?: number;
  /** Peta (style + engine) selesai dimuat, kamera mulai terbang. */
  onReady?: () => void;
  /** Dipanggil sekali tiap kamera sampai di titik (atau peta gagal dimuat). */
  onArrive?: () => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function pinElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'penam-pin';
  el.innerHTML =
    '<span class="penam-pin-pulse"></span><span class="penam-pin-pulse penam-pin-pulse-2"></span>' +
    '<span class="penam-pin-head"><span class="penam-pin-dot"></span></span>' +
    '<span class="penam-pin-shadow"></span>';
  return el;
}

/**
 * Kartu peta lokasi tagihan. Kamera terbang dari Indonesia ke titiknya,
 * pin jatuh dan berdenyut. Peta ga bisa digeser (biar ga nyangkut waktu
 * scroll di HP); tombol "Buka di Maps" buat navigasi.
 */
export default function LocationMap({
  lat,
  lng,
  label,
  caption,
  approximate = false,
  className = '',
  flyDurationMs = 1300,
  onReady,
  onArrive,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const [arrived, setArrived] = useState(false);

  // Peta gagal = anggap "sampai", biar yang nunggu ga ketahan.
  useEffect(() => {
    if (failed) onArriveRef.current?.();
  }, [failed]);
  const zoom = approximate ? 11.5 : 16;

  // Bikin peta sekali.
  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    import('./mapEngine')
      .then(({ default: maplibregl }) => {
        if (cancelled || !containerRef.current) return;
        const reduced = prefersReducedMotion();
        const instance = new maplibregl.Map({
          container: containerRef.current,
          style: STYLE_URL,
          center: reduced ? [lng, lat] : OVERVIEW.center,
          zoom: reduced ? zoom : OVERVIEW.zoom,
          interactive: false,
          // Atribusi wajib (OSM/CARTO); taruh di atas biar ga nabrak label tempat.
          attributionControl: false,
          fadeDuration: 0,
        });
        instance.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
        map = instance;
        mapRef.current = instance;
        instance.on('error', (event) => {
          // Tile gagal sesekali itu wajar; cukup dicatat.
          console.warn('[map]', event.error?.message);
        });
        instance.once('load', () => {
          if (cancelled) return;
          // Atribusi mulai dalam keadaan ciut (ikon ⓘ), bisa di-tap buat lihat.
          containerRef.current
            ?.querySelector('.maplibregl-ctrl-attrib')
            ?.classList.remove('maplibregl-compact-show');
          setReady(true);
        });
      })
      .catch((error) => {
        console.warn('[map] gagal dimuat', error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      markerRef.current?.remove();
      markerRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Terbang ke titik + jatuhin pin; jalan lagi tiap koordinat berubah.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let cancelled = false;
    const reduced = prefersReducedMotion();
    void import('./mapEngine').then(({ default: maplibregl }) => {
      if (cancelled) return;
      markerRef.current?.remove();
      setArrived(false);
      onReadyRef.current?.();
      const el = pinElement();
      if (approximate) el.classList.add('penam-pin-approx');
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]);
      markerRef.current = marker;
      const drop = () => {
        if (cancelled) return;
        marker.addTo(map);
        requestAnimationFrame(() => el.classList.add('penam-pin-in'));
        setArrived(true);
        onArriveRef.current?.();
      };
      if (reduced) {
        map.jumpTo({ center: [lng, lat], zoom });
        drop();
        return;
      }
      map.flyTo({ center: [lng, lat], zoom, duration: flyDurationMs, curve: 1.5, essential: true });
      // Pin jatuh pas kamera hampir sampai.
      map.once('moveend', drop);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, lat, lng, zoom, approximate, flyDurationMs]);

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border ${className}`}
      data-map-state={failed ? 'failed' : arrived ? 'arrived' : ready ? 'flying' : 'loading'}
    >
      <div className="relative bg-[#eef0ea]">
        <div ref={containerRef} className="h-32 w-full" aria-label={`Peta lokasi ${label ?? ''}`} role="img" />

        {!ready && !failed && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="penam-map-shimmer absolute inset-0" />
            <MapPin size={20} className="relative animate-bounce text-[#636363]" />
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-card text-center text-xs text-muted-foreground">
            <MapPin size={18} />
            Peta ga bisa dimuat.
            <span className="num">
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
          </div>
        )}
      </div>

        <AnimatePresence>
        {(ready || failed) && (
          <motion.div
            key={`${lat},${lng}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{
              delay: failed || prefersReducedMotion() ? 0 : Math.max(0, flyDurationMs / 1000 - 0.3),
              type: 'spring',
              stiffness: 260,
              damping: 24,
            }}
            className="flex min-h-16 items-center gap-3 border-t border-border px-4 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-medium leading-[22px]">{label || 'Lokasi tagihan'}</p>
              {caption && <p className="truncate text-[13px] leading-5 text-muted-foreground">{caption}</p>}
            </div>
            <ButtonLink
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              variant="secondary"
              size="sm"
              className="h-10 shrink-0 px-3.5"
            >
              Buka di Maps <ExternalLink size={12} />
            </ButtonLink>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
