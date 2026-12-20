import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Snowfall from './Snowfall';
import { SantaSleigh, garlandTile, lightsTile, santaHat, snowLip } from './Ornaments';
import { santaSays } from './celebrate';
import { killSong } from './audio';
import { stopParty } from './party';
import { prefersReducedMotion, useFestive } from './season';

const SANTA_LINES = [
  'Ho ho ho! Lunasin yang nyangkut sebelum 2027 ya.',
  'Ho ho ho! Santa juga patungan kok.',
  'Ho ho ho! Struknya jangan dibuang dulu.',
];


function SantaToast() {
  const [text, setText] = useState('');
  const index = useRef(0);
  useEffect(() => {
    let timer = 0;
    const show = (event: Event) => {
      const custom = (event as CustomEvent<string | undefined>).detail;
      setText(custom || SANTA_LINES[index.current++ % SANTA_LINES.length]);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setText(''), 2800);
    };
    window.addEventListener('p6-santa-says', show);
    return () => {
      window.removeEventListener('p6-santa-says', show);
      window.clearTimeout(timer);
    };
  }, []);
  if (!text) return null;
  return (
    <div role="status" className="p6-toast">
      {text}
    </div>
  );
}

/** Santa lewat sesekali di atas layar (bukan di beranda, di sana udah ada adegannya sendiri). */
function SantaFlyby() {
  const { pathname } = useLocation();
  const [run, setRun] = useState(0);
  const onHome = pathname === '/';

  useEffect(() => {
    if (onHome || prefersReducedMotion()) return;
    let timer = window.setTimeout(function next() {
      if (!document.hidden) setRun((value) => value + 1);
      timer = window.setTimeout(next, 25000 + Math.random() * 20000);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [onHome]);

  if (onHome || run === 0) return null;
  return (
    <button
      key={run}
      type="button"
      className="p6-flyby"
      aria-label="Santa lewat"
      onClick={() => santaSays()}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setRun(0);
      }}
    >
      <span className="p6-bob">
        <SantaSleigh className="h-auto w-[132px]" />
      </span>
    </button>
  );
}

export default function FestiveLayer() {
  const { active } = useFestive();

  useEffect(() => {
    const root = document.documentElement;
    if (!active) {
      delete root.dataset.festive;
      return;
    }
    root.dataset.festive = '';
    root.style.setProperty('--p6-lights', lightsTile());
    root.style.setProperty('--p6-garland', garlandTile());
    root.style.setProperty('--p6-hat', santaHat());
    root.style.setProperty('--p6-snowlip', snowLip());
    return () => {
      delete root.dataset.festive;
    };
  }, [active]);

  useEffect(() => {
    if (active) return;
    killSong();
    stopParty(true);
  }, [active]);

  if (!active) return null;
  return (
    <>
      <Snowfall />
      <SantaFlyby />
      <SantaToast />
    </>
  );
}
