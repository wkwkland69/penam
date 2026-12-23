import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { confetti, firework } from './celebrate';
import { prefersReducedMotion } from './season';
import { Gift } from './Ornaments';

const GIFT_COLORS: [string, string][] = [
  ['#c8242f', '#ffd34d'],
  ['#2f8a5c', '#ffffff'],
  ['#3b7fd1', '#ffd34d'],
  ['#ffcf5a', '#c8242f'],
];
const INTERVAL = 17000;

function giftSvg(index: number): string {
  const [color, ribbon] = GIFT_COLORS[index % GIFT_COLORS.length];
  return `<svg viewBox="-2 -6 24 26" width="30" height="32"><rect x="0" y="4" width="20" height="16" rx="1.5" fill="${color}"/><rect x="8.2" y="4" width="3.6" height="16" fill="${ribbon}"/><rect x="-1" y="4" width="22" height="4.5" rx="1" fill="${color}" stroke="rgba(0,0,0,.12)" stroke-width=".5"/><path d="M10 4 q-6 -8 -7.5 -1 q0 2 7.5 1 q6 -8 7.5 -1 q0 2 -7.5 1" fill="none" stroke="${ribbon}" stroke-width="2"/></svg>`;
}

function throwGift(fromX: number, fromY: number, index: number) {
  const endX = window.innerWidth * (0.2 + Math.random() * 0.4);
  const endY = Math.min(window.innerHeight * (0.4 + Math.random() * 0.2), window.innerHeight - 140);
  const peak = Math.min(fromY, endY) - 80 - Math.random() * 40;
  const control = 2 * peak - (fromY + endY) / 2;

  const gift = document.createElement('div');
  gift.setAttribute('aria-hidden', 'true');
  gift.innerHTML = giftSvg(index);
  gift.style.cssText = `position:fixed;left:${fromX - 15}px;top:${fromY - 16}px;z-index:70;pointer-events:none;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))`;
  document.body.appendChild(gift);

  const spin = -420 - Math.random() * 300;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const x = (endX - fromX) * t;
    const y = 2 * (1 - t) * t * (control - fromY) + t * t * (endY - fromY);
    frames.push({ transform: `translate(${x}px, ${y}px) rotate(${spin * t}deg) scale(${0.55 + 0.45 * Math.min(1, t * 3)})` });
  }
  const last = frames[frames.length - 1].transform as string;
  gift.animate(frames, { duration: 1000, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' }).onfinish = () => {
    // mendarat, mantul dikit, terus ilang
    gift.animate(
      [
        { transform: last, opacity: 1 },
        { transform: `${last} translateY(-14px)`, opacity: 1, offset: 0.4 },
        { transform: last, opacity: 1, offset: 0.75 },
        { transform: `${last} scale(0.6)`, opacity: 0 },
      ],
      { duration: 700, fill: 'forwards' },
    ).onfinish = () => gift.remove();
  };
}

/**
 * Santa ngintip dari pinggir kanan layar. Tiap 3 detik dia ngelakuin satu hal,
 * gantian: lempar kado, tebar konfeti, nyalain petasan.
 */
export default function StickySanta() {
  const root = useRef<HTMLDivElement>(null);
  const hand = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let step = 0;
    let gifts = 0;
    let settle = 0;
    const act = () => {
      if (document.hidden || !root.current || !hand.current) return;
      root.current.classList.remove('p6-act');
      void root.current.offsetWidth; // restart animasi
      root.current.classList.add('p6-act');
      window.clearTimeout(settle);
      settle = window.setTimeout(() => root.current?.classList.remove('p6-act'), 900);

      const kind = step++ % 3;
      // tangan baru sampai depan di tengah ayunan
      window.setTimeout(() => {
        const box = hand.current?.getBoundingClientRect();
        if (!box) return;
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (kind === 0) throwGift(x, y, gifts++);
        else if (kind === 1) {
          confetti(x - 10, y, 36);
        } else {
          firework(window.innerWidth * (0.15 + Math.random() * 0.5), 90 + Math.random() * 140);
        }
      }, 320);
    };
    const first = window.setTimeout(act, 2000);
    const timer = window.setInterval(act, INTERVAL);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.clearTimeout(settle);
    };
  }, []);

  // dirender langsung ke <body> biar selalu nempel di layar pas di-scroll
  return createPortal(
    <div ref={root} className="p6-peek-box" aria-hidden="true">
      <div className="p6-peek">
        <svg viewBox="0 0 96 132" className="p6-santa-svg">
          {/* karung */}
          <ellipse cx="80" cy="96" rx="15" ry="20" fill="#8a5a32" />
          <path d="M72 78 Q80 72 88 78" stroke="#e9b949" strokeWidth="2" fill="none" />
          <g transform="translate(73 70)">
            <Gift x={0} y={0} w={9} color="#2f8a5c" ribbon="#fff" />
          </g>
          {/* badan */}
          <path d="M20 132 Q18 84 48 76 Q78 84 76 132 Z" fill="#c8242f" />
          <rect x="45" y="80" width="6" height="52" fill="#fff" />
          <rect x="19" y="108" width="58" height="8" fill="#1d1a16" />
          <rect x="42" y="106.5" width="12" height="11" rx="1.5" fill="none" stroke="#e9b949" strokeWidth="2" />
          {/* tangan kanan pegang karung */}
          <path d="M68 88 Q79 96 77 108" stroke="#c8242f" strokeWidth="10" strokeLinecap="round" fill="none" />
          <circle cx="77" cy="110" r="5.5" fill="#fff" />
          {/* kepala */}
          <g className="p6-head">
            <circle cx="48" cy="52" r="15" fill="#f2c9a0" />
            <circle cx="39.5" cy="56" r="3.5" fill="#f29a8a" opacity="0.6" />
            <circle cx="56.5" cy="56" r="3.5" fill="#f29a8a" opacity="0.6" />
            <path d="M39 50 q3 -3.4 6 0 M51 50 q3 -3.4 6 0" stroke="#3a2412" strokeWidth="1.7" strokeLinecap="round" fill="none" />
            <path d="M32 56 Q30 79 48 85 Q66 79 64 56 Q58 64 48 64 Q38 64 32 56 Z" fill="#fff" />
            <ellipse cx="48" cy="67" rx="3" ry="2.2" fill="#8a2b2b" />
            <path d="M37 62 Q43 57 48 61 Q53 57 59 62 Q53 66 48 63 Q43 66 37 62 Z" fill="#fff" stroke="#d9e0e6" strokeWidth="0.6" />
            <circle cx="48" cy="56.5" r="3.2" fill="#e8a48c" />
            {/* topi */}
            <path d="M33 43 Q36 21 56 20 Q71 21 77 35 Q70 33 64 38 L63 43 Z" fill="#c8242f" />
            <circle cx="77.5" cy="36" r="5" fill="#fff" />
            <rect x="30" y="38" width="37" height="9" rx="4.5" fill="#fff" />
          </g>
          {/* tangan kiri yang melambai / ngelempar */}
          <g className="p6-wave">
            <path d="M28 88 Q14 76 12 58" stroke="#c8242f" strokeWidth="10" strokeLinecap="round" fill="none" />
            <rect x="6" y="57" width="12" height="5" rx="2.5" fill="#fff" />
            <circle cx="12" cy="51" r="6.5" fill="#fff" />
            <circle cx="6.8" cy="54" r="2.6" fill="#fff" />
            <circle ref={hand} cx="12" cy="51" r="3" fill="transparent" />
          </g>
        </svg>
      </div>
    </div>,
    document.body,
  );
}
