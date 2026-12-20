import { prefersReducedMotion } from './season';

const COLORS = ['#ffcf5a', '#e2434b', '#2f8a5c', '#8cc8ff', '#ffffff', '#ffa94d'];
const STAR = 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';

/** Toast dari Santa. Tanpa teks = salah satu kalimat bawaan. */
export function santaSays(text?: string): void {
  window.dispatchEvent(new CustomEvent('p6-santa-says', { detail: text }));
}

function layer(): HTMLDivElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:70;overflow:hidden';
  document.body.appendChild(el);
  return el;
}

/** Konfeti bintang, salju, dan kertas dari satu titik. */
export function confetti(cx: number, cy: number, count = 34): void {
  if (prefersReducedMotion()) return;
  const root = layer();
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const kind = i % 3;
    const color = COLORS[i % COLORS.length];
    const size = kind === 0 ? 10 + Math.random() * 6 : 5 + Math.random() * 5;
    piece.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:${size}px;height:${
      kind === 2 ? size * 0.5 : size
    }px;margin:${-size / 2}px;background:${color};${
      kind === 0 ? `clip-path:${STAR};` : kind === 1 ? 'border-radius:999px;' : 'border-radius:1px;'
    }${color === '#ffffff' ? 'box-shadow:0 0 0 1px rgba(122,146,170,.5);' : ''}`;
    root.appendChild(piece);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const speed = 90 + Math.random() * 150;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;
    const spin = (Math.random() - 0.5) * 720;
    piece.animate(
      [
        { transform: 'translate(0,0) rotate(0deg) scale(0.4)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx * 1.25}px,${dy + 220}px) rotate(${spin}deg) scale(0.9)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' },
    );
  }
  window.setTimeout(() => root.remove(), 2000);
}

/** Petasan / kembang api: percikan melingkar yang jatuh pelan. */
export function firework(cx: number, cy: number, color = COLORS[Math.floor(Math.random() * 4)]): void {
  if (prefersReducedMotion()) return;
  const root = layer();
  const flash = document.createElement('span');
  flash.style.cssText = `position:absolute;left:${cx - 30}px;top:${cy - 30}px;width:60px;height:60px;transform-origin:center;border-radius:999px;background:radial-gradient(${color}aa, transparent 70%)`;
  root.appendChild(flash);
  flash.animate([{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.6)' }], {
    duration: 500,
    fill: 'forwards',
  });
  const sparks = 34;
  for (let i = 0; i < sparks; i++) {
    const spark = document.createElement('span');
    const tone = i % 4 === 0 ? '#fff6c8' : color;
    spark.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:5px;height:5px;margin:-2.5px;border-radius:999px;background:${tone};box-shadow:0 0 8px 2px ${tone}`;
    root.appendChild(spark);
    const angle = (i / sparks) * Math.PI * 2 + Math.random() * 0.2;
    const dist = 65 + Math.random() * 55;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    spark.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx * 1.1}px,${dy + 40}px) scale(.3)`, opacity: 0 },
      ],
      { duration: 1100 + Math.random() * 300, easing: 'cubic-bezier(.15,.8,.3,1)', fill: 'forwards' },
    );
  }
  window.setTimeout(() => root.remove(), 1600);
}

/**
 * Ledakan bintang, salju, dan konfeti dari tombol yang barusan dipencet.
 * Cuma jalan pas Mode Natal aktif.
 */
export function celebrate(message = 'Lunas! Satu nama dicoret dari daftar utang Santa.'): void {
  if (!document.documentElement.hasAttribute('data-festive')) return;
  santaSays(message);
  const origin =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement.getBoundingClientRect()
      : new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0);
  confetti(origin.left + origin.width / 2, origin.top + origin.height / 2);
}
