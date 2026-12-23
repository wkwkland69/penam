import { useCallback, useEffect, useState } from 'react';

/** Mode tampilan. "auto" = ikut jam WIB: gelap 18.00–06.00. */
export type ThemePref = 'auto' | 'light' | 'dark';

const KEY = 'p6_theme';
const EVENT = 'p6-theme-change';
export const DARK_FROM = 18;
export const DARK_UNTIL = 6;

/** Jam sekarang di WIB (UTC+7), ga peduli zona waktu HP. */
export function wibHour(now = new Date()): number {
  return (now.getUTCHours() + 7) % 24;
}

export function readThemePref(): ThemePref {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function isDark(pref = readThemePref(), now = new Date()): boolean {
  if (pref !== 'auto') return pref === 'dark';
  const hour = wibHour(now);
  return hour >= DARK_FROM || hour < DARK_UNTIL;
}

export function applyTheme() {
  const dark = isDark();
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#12110e' : '#f6f2e7');
}

let started = false;
/** Cek ulang tiap menit dan pas app dibuka lagi, biar ganti sendiri jam 18.00 / 06.00 WIB. */
export function startThemeClock() {
  if (started) return;
  started = true;
  applyTheme();
  window.setInterval(applyTheme, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) applyTheme();
  });
  window.addEventListener('storage', applyTheme);
  window.addEventListener(EVENT, applyTheme);
}

export function useTheme() {
  const [pref, setPrefState] = useState<ThemePref>(readThemePref);
  const [dark, setDark] = useState(() => isDark(pref));

  useEffect(() => {
    const sync = () => {
      const next = readThemePref();
      setPrefState(next);
      setDark(isDark(next));
    };
    const timer = window.setInterval(sync, 60_000);
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setPref = useCallback((next: ThemePref) => {
    try {
      if (next === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      // mode private
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { pref, dark, setPref };
}
