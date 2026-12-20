import { useEffect, useState } from 'react';

/**
 * Lagu Natal dari file audio, diputer cuma kalau user mencet tombolnya.
 * Sekali puter (ga looping), fade in dan fade out 2 detik.
 * Volume diatur lewat Web Audio karena iPhone ngabaikan `audio.volume`.
 *
 * Taruh file lagunya di public/sounds/ dengan salah satu nama di SOURCES.
 */

const SOURCES = ['/sounds/xmas.m4a', '/sounds/xmas.mp3', '/sounds/xmas.mp4', '/sounds/xmas.aac'];
const FADE = 2;
const EVENT = 'p6-song-change';

export type SongState = 'idle' | 'loading' | 'playing' | 'stopping' | 'missing';

let state: SongState = 'idle';
let audio: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let stopTimer = 0;

function setState(next: SongState) {
  state = next;
  window.dispatchEvent(new Event(EVENT));
}

export function songState(): SongState {
  return state;
}

/** Cari file lagu yang beneran ada dan bisa diputer. */
function load(): Promise<HTMLAudioElement | null> {
  if (audio) return Promise.resolve(audio);
  return new Promise((resolve) => {
    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    let index = 0;
    const tryNext = () => {
      if (index >= SOURCES.length) {
        el.removeEventListener('error', tryNext);
        resolve(null);
        return;
      }
      el.src = SOURCES[index++];
      el.load();
    };
    el.addEventListener('error', tryNext);
    el.addEventListener(
      'canplay',
      () => {
        el.removeEventListener('error', tryNext);
        audio = el;
        resolve(el);
      },
      { once: true },
    );
    tryNext();
  });
}

function graph(el: HTMLAudioElement) {
  if (ctx && gain) return;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  ctx = new Ctor();
  gain = ctx.createGain();
  gain.gain.value = 0;
  ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
}

function ramp(to: number, seconds: number) {
  if (ctx && gain) {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(to, now + seconds);
  } else if (audio) {
    audio.volume = to; // fallback kalau Web Audio ga ada
  }
}

/** Mulai lagu dari awal. Harus dipanggil dari klik user. */
export async function playSong(): Promise<boolean> {
  window.clearTimeout(stopTimer);
  setState('loading');
  // AudioContext dibikin/di-resume di dalam klik biar ga diblok browser
  if (ctx) void ctx.resume();
  const el = await load();
  if (!el) {
    setState('missing');
    return false;
  }
  graph(el);
  if (ctx) await ctx.resume().catch(() => undefined);
  el.currentTime = 0;
  el.loop = false;
  el.onended = () => setState('idle');
  try {
    if (gain) gain.gain.value = 0;
    await el.play();
  } catch {
    setState('idle');
    return false;
  }
  ramp(1, FADE);
  // fade out 2 detik sebelum lagunya habis
  const left = (el.duration || 0) - el.currentTime;
  if (Number.isFinite(left) && left > FADE + 0.5) {
    stopTimer = window.setTimeout(() => ramp(0, FADE), (left - FADE) * 1000);
  }
  setState('playing');
  return true;
}

/** Stop dengan fade out 2 detik. */
export function stopSong(): void {
  if (!audio || state !== 'playing') {
    if (state !== 'missing') setState('idle');
    return;
  }
  window.clearTimeout(stopTimer);
  setState('stopping');
  ramp(0, FADE);
  stopTimer = window.setTimeout(() => {
    audio?.pause();
    setState('idle');
  }, FADE * 1000);
}

/** Stop langsung tanpa fade (misal Mode Natal dimatiin). */
export function killSong(): void {
  window.clearTimeout(stopTimer);
  audio?.pause();
  if (state !== 'idle') setState('idle');
}

export function useSong(): SongState {
  const [value, setValue] = useState(state);
  useEffect(() => {
    const sync = () => setValue(state);
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return value;
}
