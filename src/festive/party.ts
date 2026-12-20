import { prefersReducedMotion } from './season';
import { firework } from './celebrate';

const LASER_COLORS = ['#ff2d55', '#2dff8a', '#ffd60a', '#32d7ff', '#c46bff', '#ff8a1f'];
const CONFETTI_COLORS = ['#ffcf5a', '#e2434b', '#2f8a5c', '#8cc8ff', '#ffffff', '#ffa94d', '#c46bff'];
const STAR = 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';

let layer: HTMLDivElement | null = null;
let follow = 0;
let button: HTMLElement | null = null;

function track() {
  if (!layer || !button) return;
  const box = button.getBoundingClientRect();
  layer.style.setProperty('--lx', `${box.left + box.width / 2}px`);
  layer.style.setProperty('--ly', `${box.top + box.height / 2}px`);
  follow = requestAnimationFrame(track);
}

/**
 * Laser DJ yang keluar dari sekitar tombol dan nyapu seluruh halaman.
 * Jalan sampai stopLasers() dipanggil.
 */
export function startLasers(from: HTMLElement): void {
  if (prefersReducedMotion()) return;
  stopLasers(true);
  button = from;
  layer = document.createElement('div');
  layer.className = 'p6-club';
  layer.setAttribute('aria-hidden', 'true');

  const beams = 14;
  for (let i = 0; i < beams; i++) {
    const beam = document.createElement('span');
    beam.className = 'p6-laser';
    const color = LASER_COLORS[i % LASER_COLORS.length];
    // sebar ke kiri-atas dan kiri-bawah (tombolnya di kanan bawah kartu)
    const base = -200 + (i / (beams - 1)) * 220;
    const sweep = 18 + Math.random() * 28;
    beam.style.setProperty('--c', color);
    beam.style.setProperty('--a0', `${base - sweep}deg`);
    beam.style.setProperty('--a1', `${base + sweep}deg`);
    beam.style.animationDuration = `${1.1 + Math.random() * 1.6}s, 0.9s`;
    beam.style.animationDelay = `${-Math.random() * 2}s, ${-Math.random()}s`;
    layer.appendChild(beam);
  }
  const glow = document.createElement('span');
  glow.className = 'p6-laser-source';
  layer.appendChild(glow);
  for (let i = 0; i < 4; i++) {
    const spot = document.createElement('span');
    spot.className = 'p6-spot';
    spot.style.setProperty('--c', LASER_COLORS[(i * 2) % LASER_COLORS.length]);
    spot.style.animationDelay = `${-i * 1.3}s`;
    spot.style.animationDuration = `${4 + i}s`;
    layer.appendChild(spot);
  }

  document.body.appendChild(layer);
  document.documentElement.classList.add('p6-party');
  track();
}

export function stopLasers(instant = false): void {
  cancelAnimationFrame(follow);
  document.documentElement.classList.remove('p6-party');
  const old = layer;
  layer = null;
  button = null;
  if (!old) return;
  if (instant) {
    old.remove();
    return;
  }
  old.classList.add('p6-club-out');
  window.setTimeout(() => old.remove(), 2000);
}

/** Hujan konfeti dari atas layar, sekali per klik. */
export function confettiRain(count = 180, spread = 2600): void {
  if (prefersReducedMotion()) return;
  const root = document.createElement('div');
  root.setAttribute('aria-hidden', 'true');
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:71;overflow:hidden';
  document.body.appendChild(root);
  const w = window.innerWidth;
  const h = window.innerHeight;
  let longest = 0;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const kind = i % 4;
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    const size = kind === 0 ? 9 + Math.random() * 6 : 6 + Math.random() * 5;
    const x = Math.random() * w;
    piece.style.cssText = `position:absolute;left:${x}px;top:-20px;width:${size}px;height:${
      kind === 2 ? size * 0.45 : kind === 3 ? size * 1.6 : size
    }px;background:${color};${
      kind === 0 ? `clip-path:${STAR};` : kind === 1 ? 'border-radius:999px;' : 'border-radius:1px;'
    }${color === '#ffffff' ? 'box-shadow:0 0 0 1px rgba(122,146,170,.5);' : ''}`;
    root.appendChild(piece);
    const drift = (Math.random() - 0.5) * 160;
    const spin = (Math.random() - 0.5) * 1080;
    const duration = 2600 + Math.random() * 2200;
    const delay = Math.random() * spread;
    longest = Math.max(longest, duration + delay);
    piece.animate(
      [
        { transform: 'translate(0,0) rotate(0deg) rotateY(0deg)' },
        { transform: `translate(${drift * 0.6}px, ${h * 0.5}px) rotate(${spin / 2}deg) rotateY(540deg)`, offset: 0.5 },
        { transform: `translate(${drift}px, ${h + 40}px) rotate(${spin}deg) rotateY(1080deg)` },
      ],
      { duration, delay, easing: 'linear', fill: 'both' },
    );
  }
  window.setTimeout(() => root.remove(), longest + 200);
}

/** Roket dari pinggir kiri atau kanan HP, meluncur terus meledak jadi petasan. */
function rocket(fromLeft: boolean) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const sx = fromLeft ? -6 : w + 6;
  const sy = h * (0.55 + Math.random() * 0.35);
  const tx = fromLeft ? w * (0.12 + Math.random() * 0.38) : w * (0.5 + Math.random() * 0.38);
  const ty = h * (0.1 + Math.random() * 0.3);
  const angle = (Math.atan2(ty - sy, tx - sx) * 180) / Math.PI;
  const color = LASER_COLORS[Math.floor(Math.random() * LASER_COLORS.length)];

  const trail = document.createElement('span');
  trail.setAttribute('aria-hidden', 'true');
  trail.style.cssText = `position:fixed;left:${sx}px;top:${sy}px;width:26px;height:3px;margin:-1.5px 0 0 -26px;z-index:70;pointer-events:none;border-radius:3px;transform-origin:100% 50%;background:linear-gradient(90deg,transparent,${color},#fff);box-shadow:0 0 8px 2px ${color}`;
  document.body.appendChild(trail);
  const duration = 650 + Math.random() * 300;
  trail.animate(
    [
      { transform: `translate(0,0) rotate(${angle}deg)`, opacity: 1 },
      { transform: `translate(${tx - sx}px, ${ty - sy}px) rotate(${angle}deg)`, opacity: 1 },
    ],
    { duration, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' },
  ).onfinish = () => {
    trail.remove();
    firework(tx, ty, color);
  };
}

let partyTimers: number[] = [];

/** Pesta penuh: laser + hujan konfeti + roket kiri-kanan, jalan terus sampai stopParty(). */
export function startParty(from: HTMLElement): void {
  stopParty(true);
  startLasers(from);
  if (prefersReducedMotion()) return;
  confettiRain(160, 1800);
  partyTimers.push(window.setInterval(() => !document.hidden && confettiRain(45, 1400), 1400));
  let left = true;
  partyTimers.push(
    window.setInterval(() => {
      if (document.hidden) return;
      rocket(left);
      if (Math.random() < 0.45) window.setTimeout(() => rocket(!left), 260);
      left = !left;
    }, 900),
  );
}

export function stopParty(instant = false): void {
  partyTimers.forEach((id) => window.clearInterval(id));
  partyTimers = [];
  stopLasers(instant);
}
