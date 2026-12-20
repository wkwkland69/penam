import { seeded } from './season';

export const BULBS = ['#ffcf5a', '#e2434b', '#7fd6a4', '#8cc8ff', '#ffa94d'];

/** Kereta Santa + dua rusa, ngadep kanan. viewBox 0 0 200 64. */
export function SantaSleigh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 64" className={className} aria-hidden="true">
      {/* jejak kilau di belakang kereta */}
      <g className="p6-trail">
        <circle cx="4" cy="46" r="1.4" fill="#ffe08a" />
        <circle cx="-6" cy="42" r="1" fill="#ffe08a" />
        <circle cx="-14" cy="47" r="0.9" fill="#fff" />
        <circle cx="-22" cy="43" r="0.7" fill="#ffe08a" />
      </g>
      {/* tali kekang */}
      <path d="M56 17 Q100 30 168 21" stroke="#6b3e1f" strokeWidth="0.9" fill="none" />
      <path d="M72 32 Q92 34 104 31 M126 28 Q136 28 144 26" stroke="#6b3e1f" strokeWidth="1.2" fill="none" />
      {/* karung hadiah */}
      <ellipse cx="25" cy="18" rx="10" ry="9" fill="#8a5a32" />
      <path d="M21 10 Q25 6 29 10" stroke="#e9b949" strokeWidth="1.4" fill="none" />
      {/* Santa */}
      <circle cx="46" cy="21" r="9" fill="#c8242f" />
      <circle cx="50" cy="10" r="5" fill="#f2c9a0" />
      <path d="M45 11 Q50 22 55.5 11 Z" fill="#fff" />
      <path d="M45 7.5 Q49 -2 59 2.5 L55 7.5 Z" fill="#c8242f" />
      <rect x="44" y="6" width="12" height="2.8" rx="1.2" fill="#fff" />
      <circle cx="59.5" cy="2.5" r="2" fill="#fff" />
      <path d="M52 17 L57 17" stroke="#f2c9a0" strokeWidth="2.4" strokeLinecap="round" />
      {/* kereta */}
      <path d="M12 34 Q12 22 26 22 L62 22 Q71 22 73 30 L71 40 Q69 45 62 45 L24 45 Q12 45 12 34 Z" fill="#b3262e" />
      <path d="M17 37 L69 37" stroke="#e9b949" strokeWidth="1.8" />
      <path d="M8 51 L66 51 Q77 51 79 44" stroke="#e9b949" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M28 45 L26 51 M58 45 L58 51" stroke="#e9b949" strokeWidth="1.6" />
      <Reindeer x={112} y={31} />
      <Reindeer x={152} y={26} lead />
    </svg>
  );
}

function Reindeer({ x, y, lead }: { x: number; y: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
    <g className={lead ? 'p6-gallop p6-gallop-b' : 'p6-gallop'}>
      <g stroke="#7a4d24" strokeWidth="2" strokeLinecap="round">
        <path d="M-8 4 L-13 12 M-5 4 L-2 12 M6 4 L1 11 M9 3 L15 10" />
      </g>
      <ellipse cx="0" cy="0" rx="13" ry="6" fill="#8b5a2b" />
      <path d="M8 -3 L15 -11 L22 -10 L21.5 -7 L15 -6 L12 1 Z" fill="#8b5a2b" />
      <path d="M-13 -2 L-17 -5 L-14 0 Z" fill="#8b5a2b" />
      <g stroke="#5a3a1c" strokeWidth="1.2" strokeLinecap="round" fill="none">
        <path d="M15.5 -11 L12.5 -18 M13.8 -15 L10.8 -16.5 M18 -11 L19 -18.5 M18.7 -15 L21.6 -16.6" />
      </g>
      <circle cx="18.2" cy="-9" r="0.8" fill="#1d130a" />
      {lead ? (
        <>
          <circle cx="22.4" cy="-8.4" r="4" fill="#ff4d4d" opacity="0.35" className="p6-nose" />
          <circle cx="22.4" cy="-8.4" r="1.8" fill="#ff3b3b" />
        </>
      ) : (
        <circle cx="22.2" cy="-8.4" r="1.3" fill="#3a2412" />
      )}
    </g>
    </g>
  );
}

/**
 * Pohon cemara dengan lampu kelap-kelip dan bintang di pucuk.
 * (x, base) = titik tengah bawah; h = tinggi.
 */
export function Tree({ x, base, h, seed = 1 }: { x: number; base: number; h: number; seed?: number }) {
  const rand = seeded(seed * 9301 + 17);
  const w = h * 0.62;
  const top = base - h;
  const trunkH = h * 0.1;
  const body = base - trunkH;
  const tiers = [
    { y0: top, y1: top + h * 0.38, w: w * 0.55 },
    { y0: top + h * 0.2, y1: top + h * 0.64, w: w * 0.78 },
    { y0: top + h * 0.42, y1: body, w },
  ];

  const lights: { cx: number; cy: number; color: string; delay: number; dur: number }[] = [];
  tiers.forEach((tier, index) => {
    const count = 3 + index * 2;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const yy = tier.y0 + (tier.y1 - tier.y0) * (0.55 + 0.4 * t);
      const half = ((yy - tier.y0) / (tier.y1 - tier.y0)) * (tier.w / 2) * 0.82;
      lights.push({
        cx: x - half + t * half * 2,
        cy: yy - (index % 2 ? t : 1 - t) * 3,
        color: BULBS[Math.floor(rand() * BULBS.length)],
        delay: -rand() * 3,
        dur: 1.2 + rand() * 1.8,
      });
    }
  });

  const r = Math.max(1.1, h / 55);
  const star = h * 0.085;

  return (
    <g>
      <rect x={x - w * 0.06} y={body - 1} width={w * 0.12} height={trunkH + 1} fill="#5b3a22" />
      {tiers.map((tier, index) => (
        <g key={index}>
          <path
            d={`M${x} ${tier.y0} L${x + tier.w / 2} ${tier.y1} Q${x} ${tier.y1 + 4} ${x - tier.w / 2} ${tier.y1} Z`}
            fill={index === 0 ? '#2f6b4a' : index === 1 ? '#285e41' : '#1f4d36'}
          />
          <path
            d={`M${x - tier.w / 2} ${tier.y1} Q${x - tier.w / 4} ${tier.y1 - 3} ${x} ${tier.y1 + 1.5} Q${x + tier.w / 4} ${tier.y1 - 2} ${x + tier.w / 2} ${tier.y1} Q${x} ${tier.y1 + 4.5} ${x - tier.w / 2} ${tier.y1} Z`}
            fill="#f4f7fa"
            opacity="0.9"
          />
        </g>
      ))}
      {lights.map((light, index) => (
        <g
          key={index}
          className="p6-twinkle"
          style={{ animationDelay: `${light.delay}s`, animationDuration: `${light.dur}s` }}
        >
          <circle cx={light.cx} cy={light.cy} r={r * 2.6} fill={light.color} opacity="0.28" />
          <circle cx={light.cx} cy={light.cy} r={r} fill={light.color} />
        </g>
      ))}
      <g className="p6-star" style={{ transformOrigin: `${x}px ${top - 1}px` }}>
        <circle cx={x} cy={top - 1} r={star * 1.5} fill="#ffd970" opacity="0.22" />
        <path d={starPath(x, top - 1, star, star * 0.45)} fill="#ffd34d" />
      </g>
    </g>
  );
}

function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(2)} ${(cy + Math.sin(angle) * radius).toFixed(2)}`);
  }
  return `M${points.join(' L')} Z`;
}

/** Tile SVG lampu untai buat nempel di atas tombol. Lebar 72, tinggi 18. */
export function lightsTile(): string {
  const bulbs = [9, 27, 45, 63]
    .map((bx, index) => {
      const color = BULBS[index];
      const dur = [1.7, 2.3, 1.4, 2.0][index];
      const begin = [0, 0.6, 1.1, 0.3][index];
      return `<g><animate attributeName='opacity' values='1;0.55;1' dur='${dur}s' begin='-${begin}s' repeatCount='indefinite'/><circle cx='${bx}' cy='11' r='5.5' fill='${color}' opacity='0.35'/><ellipse cx='${bx}' cy='11' rx='2.3' ry='3.1' fill='${color}'/></g><rect x='${bx - 1.3}' y='5.6' width='2.6' height='2.4' rx='0.6' fill='%233b4a3f'/>`;
    })
    .join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='72' height='18' viewBox='0 0 72 18'><path d='M0 3 Q18 11 36 3 Q54 11 72 3' stroke='%232e3a31' stroke-width='1.1' fill='none'/>${bulbs}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
}

function dataUri(svg: string): string {
  return `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
}

/** Untaian lampu besar buat digantung di bawah header. Lebar 120, tinggi 26. */
export function garlandTile(): string {
  const xs = [15, 45, 75, 105];
  const order = [0, 1, 2, 3, 4];
  const bulbs = xs
    .map((bx, index) => {
      const color = BULBS[order[(index + 1) % order.length]];
      const dur = [1.9, 1.3, 2.4, 1.6][index];
      const begin = [0.2, 0.9, 0.5, 1.4][index];
      return `<rect x='${bx - 1.8}' y='8' width='3.6' height='3.2' rx='0.8' fill='#3b4a3f'/><g><animate attributeName='opacity' values='1;0.45;1' dur='${dur}s' begin='-${begin}s' repeatCount='indefinite'/><circle cx='${bx}' cy='16' r='8' fill='${color}' opacity='0.3'/><ellipse cx='${bx}' cy='16' rx='3.4' ry='4.6' fill='${color}'/><ellipse cx='${bx - 1.1}' cy='14.3' rx='0.9' ry='1.5' fill='#fff' opacity='0.7'/></g>`;
    })
    .join('');
  return dataUri(
    `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='26' viewBox='0 0 120 26'><path d='M0 4 Q15 13 30 4 Q45 13 60 4 Q75 13 90 4 Q105 13 120 4' stroke='#2e3a31' stroke-width='1.2' fill='none'/>${bulbs}</svg>`,
  );
}

/** Topi Santa buat avatar. */
export function santaHat(): string {
  return dataUri(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 32'><path d='M5 25 Q12 3 31 5 Q28 13 33 24 Z' fill='#c8242f'/><path d='M13 12 Q20 6 29 7' stroke='#e4505a' stroke-width='1.6' fill='none' opacity='0.6'/><rect x='2' y='21' width='34' height='8.5' rx='4.2' fill='#fff'/><rect x='2' y='21' width='34' height='8.5' rx='4.2' fill='none' stroke='#c9d3dc' stroke-width='0.8'/><circle cx='33' cy='6' r='4.6' fill='#fff' stroke='#c9d3dc' stroke-width='0.8'/></svg>`,
  );
}

/** Lapisan salju yang numpuk di pinggir atas kartu. Lebar 120, tinggi 10. */
export function snowLip(): string {
  return dataUri(
    `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='10' viewBox='0 0 120 10'><path d='M0 9 Q4 4 10 6 Q16 1 24 5 Q30 2 36 6 Q44 0 54 5 Q60 3 66 6 Q74 1 84 5 Q90 2 98 6 Q106 0 114 5 Q118 4 120 9 Z' fill='#fff'/><path d='M0 9 Q4 4 10 6 Q16 1 24 5 Q30 2 36 6 Q44 0 54 5 Q60 3 66 6 Q74 1 84 5 Q90 2 98 6 Q106 0 114 5 Q118 4 120 9' fill='none' stroke='#b9c7d3' stroke-width='0.7'/></svg>`,
  );
}

/** Tiga pohon kecil, buat halaman kosong, splash, dan login. */
export function TreeTrio({ className }: { className?: string }) {
  return (
    <svg viewBox="0 -8 120 68" className={className} aria-hidden="true">
      <Tree x={22} base={58} h={42} seed={2} />
      <Tree x={56} base={58} h={56} seed={4} />
      <Tree x={90} base={58} h={36} seed={6} />
      <Gift x={70} y={50} w={9} color="#c8242f" ribbon="#ffd34d" />
      <Gift x={38} y={52} w={7} color="#2f8a5c" ribbon="#fff" />
    </svg>
  );
}

/** Kado kecil. (x, y) = pojok kiri atas kotak. */
export function Gift({ x, y, w, color, ribbon }: { x: number; y: number; w: number; color: string; ribbon: string }) {
  const h = w * 0.85;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={0.8} fill={color} />
      <rect x={x + w / 2 - w * 0.09} y={y} width={w * 0.18} height={h} fill={ribbon} />
      <rect x={x - 0.6} y={y} width={w + 1.2} height={h * 0.25} rx={0.6} fill={color} />
      <path
        d={`M${x + w / 2} ${y} q${-w * 0.35} ${-w * 0.45} ${-w * 0.42} ${-w * 0.05} q0 ${w * 0.12} ${w * 0.42} ${w * 0.05} q${w * 0.35} ${-w * 0.45} ${w * 0.42} ${-w * 0.05} q0 ${w * 0.12} ${-w * 0.42} ${w * 0.05}`}
        fill="none"
        stroke={ribbon}
        strokeWidth={w * 0.1}
      />
    </g>
  );
}

/** Kembang api buat malam tahun baru. */
export function Fireworks() {
  const bursts = [
    { x: 150, y: 40, color: '#ffcf5a', delay: 0 },
    { x: 205, y: 26, color: '#e2434b', delay: 1.1 },
    { x: 120, y: 62, color: '#8cc8ff', delay: 2.0 },
    { x: 238, y: 52, color: '#7fd6a4', delay: 2.8 },
  ];
  return (
    <g>
      {bursts.map((burst, index) => (
        <g
          key={index}
          className="p6-firework"
          style={{ animationDelay: `${burst.delay}s`, transformOrigin: `${burst.x}px ${burst.y}px` }}
        >
          {Array.from({ length: 12 }, (_, i) => {
            const angle = (i / 12) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={burst.x + Math.cos(angle) * 4}
                y1={burst.y + Math.sin(angle) * 4}
                x2={burst.x + Math.cos(angle) * 14}
                y2={burst.y + Math.sin(angle) * 14}
                stroke={burst.color}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            );
          })}
          <circle cx={burst.x} cy={burst.y} r="2" fill="#fff" />
        </g>
      ))}
    </g>
  );
}
