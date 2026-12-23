import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { haptic } from '../lib/haptics';

type Phase = 'idle' | 'drag' | 'process' | 'done' | 'fail';

const KNOB = 52;
const PAD = 4;
/** Lepas di atas 88% jalur = jadi. */
const THRESHOLD = 0.88;
/** Getar tiap lewat seperlima jalur. */
const TICKS = 5;
/** Proses ditahan minimal segini biar keliatan "kerja", walau server-nya cepet. */
const MIN_PROCESS_MS = 1250;
const DONE_MS = 950;
/** Blok progres nyala dengan jeda ga rata, kayak proses beneran. */
const BAR_DELAYS = [0, 80, 240, 290, 470, 640, 690, 860, 1010, 1100];

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * Geser buat konfirmasi. Abis lepas: proses patah-patah (spinner 8 jari, blok progres),
 * terus centang. Getar tiap seperlima jalur, pas kena ujung, pas sukses atau gagal.
 */
export default function SlideToConfirm({
  label,
  processingLabel = 'Nyatet pembayaran',
  doneLabel = 'Lunas',
  disabled = false,
  onConfirm,
  onFinish,
}: {
  label: string;
  processingLabel?: string;
  doneLabel?: string;
  disabled?: boolean;
  /** Balikin true kalau berhasil. */
  onConfirm: () => Promise<boolean>;
  /** Dipanggil abis animasi centang selesai. */
  onFinish?: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState(0);
  const [x, setX] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const xRef = useRef(0);
  const drag = useRef<{ startX: number; bucket: number } | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setMax(Math.max(0, track.clientWidth - KNOB - PAD * 2));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  function move(next: number) {
    xRef.current = next;
    setX(next);
  }

  async function confirm() {
    setPhase('process');
    move(max);
    haptic('impact');
    const started = Date.now();
    let ok = false;
    try {
      ok = await onConfirm();
    } catch {
      ok = false;
    }
    const wait = MIN_PROCESS_MS - (Date.now() - started);
    if (wait > 0) await sleep(wait);
    if (!mounted.current) return;
    if (ok) {
      setPhase('done');
      haptic('success');
      await sleep(DONE_MS);
      if (mounted.current) onFinish?.();
      return;
    }
    haptic('error');
    setPhase('fail');
    move(0);
    await sleep(450);
    if (mounted.current) setPhase('idle');
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || phase !== 'idle' || max <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX - xRef.current, bucket: 0 };
    setPhase('drag');
    haptic('tick');
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state) return;
    const next = Math.min(max, Math.max(0, event.clientX - state.startX));
    move(next);
    const bucket = Math.floor((next / max) * TICKS);
    if (bucket !== state.bucket) {
      state.bucket = bucket;
      haptic(bucket >= TICKS ? 'impact' : 'tick');
    }
  }

  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    if (max > 0 && xRef.current >= max * THRESHOLD) {
      void confirm();
    } else {
      setPhase('idle');
      move(0);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key === 'Enter' || event.key === ' ') && phase === 'idle' && !disabled) {
      event.preventDefault();
      void confirm();
    }
  }

  const progress = max > 0 ? x / max : 0;
  const settled = phase === 'process' || phase === 'done';
  const spring = phase === 'drag' ? 'none' : 'transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1), width 520ms cubic-bezier(0.34, 1.56, 0.64, 1)';

  return (
    <div
      ref={trackRef}
      className="slide-track"
      data-phase={phase}
      data-disabled={disabled || undefined}
      style={{ '--p': progress } as CSSProperties}
    >
      <span
        className="slide-fill"
        aria-hidden
        style={{ width: settled ? '100%' : x + KNOB + PAD * 2, transition: spring }}
      />

      {phase === 'process' ? (
        <>
          <span className="slide-label slide-label-proc" aria-live="polite">
            {processingLabel}
            <span className="slide-dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          </span>
          <span className="slide-bar" aria-hidden>
            {BAR_DELAYS.map((delay) => (
              <i key={delay} style={{ animationDelay: `${delay}ms` }} />
            ))}
          </span>
        </>
      ) : phase === 'done' ? (
        <span className="slide-label" aria-live="polite">
          {doneLabel}
        </span>
      ) : (
        <span className="slide-label slide-shimmer" style={{ opacity: Math.max(0, 1 - progress * 1.6) }}>
          {label}
        </span>
      )}

      <button
        type="button"
        className="slide-knob"
        aria-label={`${label}. Geser ke kanan, atau tekan Enter.`}
        disabled={disabled}
        style={{ transform: `translateX(${settled ? max : x}px)`, transition: spring }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        {phase === 'process' ? (
          <span className="ios-spinner" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ transform: `rotate(${i * 45}deg)`, opacity: 0.18 + i * 0.11 }} />
            ))}
          </span>
        ) : phase === 'done' ? (
          <Check size={24} strokeWidth={3} className="slide-check" />
        ) : (
          <ChevronRight size={24} strokeWidth={2.6} />
        )}
      </button>
    </div>
  );
}
