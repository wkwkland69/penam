import { Navigate, useLocation } from 'react-router-dom';

const KEY = 'p6_next';
// Cadangan kalau sessionStorage diblok (mode private).
let memory = '/';

export function nextPath(): string {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

/** Dipakai waktu belum login: catat tujuan awal, lalu ke layar login. */
export function RememberAndLogin() {
  const { pathname } = useLocation();
  // Cuma halaman tagihan yang diinget; sisanya balik ke beranda (juga habis logout).
  memory = pathname.startsWith('/bills/') ? pathname : '/';
  try {
    sessionStorage.setItem(KEY, memory);
  } catch {
    // pakai memory aja
  }
  return <Navigate to="/login" replace />;
}
