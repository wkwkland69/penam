import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './season';

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
  alpha: number;
}

/**
 * Salju tipis di atas seluruh halaman. Kanvas ga nangkep klik.
 * Kepingan dikasih pinggiran abu-biru biar tetap kelihatan di kertas krem.
 */
export default function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = performance.now();
    let wind = 0;

    const make = (y?: number): Flake => {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: y ?? Math.random() * height,
        r: 1 + depth * 2.6,
        vy: 14 + depth * 34,
        sway: 6 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.45 + depth * 0.5,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(70, Math.round((width * height) / 9000));
      flakes = Array.from({ length: target }, () => make());
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      wind = Math.sin(now / 7000) * 10;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.phase += dt * 0.9;
        f.x += (Math.sin(f.phase) * f.sway + wind) * dt;
        if (f.y > height + 6) Object.assign(f, make(-6));
        if (f.x > width + 6) f.x = -6;
        if (f.x < -6) f.x = width + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
        ctx.fill();
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = `rgba(122,146,170,${f.alpha * 0.55})`;
        ctx.stroke();
      }
      frame = requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    resize();
    frame = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
    />
  );
}
