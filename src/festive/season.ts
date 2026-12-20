import { useCallback, useEffect, useState } from 'react';

const KEY = 'p6_festive_off';
const EVENT = 'p6-festive-change';

/** Musim Natal & tahun baru: 1 Des – 6 Jan. `?festive=1` buat ngetes di luar musim. */
export function inSeason(now = new Date()): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('festive') === '1') return true;
  } catch {
    // abaikan
  }
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}

function readOff(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Status mode Natal: aktif kalau lagi musimnya dan ga dimatiin user. */
export function useFestive() {
  const [off, setOff] = useState(readOff);
  const season = inSeason();

  useEffect(() => {
    const sync = () => setOff(readOff());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    try {
      if (enabled) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, '1');
    } catch {
      // mode private
    }
    setOff(!enabled);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { season, active: season && !off, setEnabled };
}

/** Angka acak yang stabil per seed, biar posisi lampu ga loncat tiap render. */
export function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
