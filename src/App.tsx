import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Bootstrap } from '../shared/types';
import { ApiError, api } from './lib/api';
import BottomNav, { showsBottomNav } from './components/BottomNav';
import Login from './pages/Login';
import { RememberAndLogin, nextPath } from './lib/nextPath';
import Home from './pages/Home';
import NewBill from './pages/NewBill';
import BillDetail from './pages/BillDetail';
import ActivityPage from './pages/ActivityPage';
import Profile from './pages/Profile';
import FestiveLayer from './festive/FestiveLayer';
import { TreeTrio } from './festive/Ornaments';
import { AppToaster } from './lib/toast';

interface AppContextValue {
  boot: Bootstrap;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  tick: number;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('App context belum siap.');
  return value;
}

function Splash() {
  return (
    <div className="safe-top flex min-h-dvh flex-col items-center justify-center gap-2">
      <TreeTrio className="p6-only h-20 w-auto" />
      <div className="font-display text-4xl font-semibold tracking-[-0.02em]">P6</div>
      <p className="text-sm text-muted-foreground">nyiapin struk…</p>
    </div>
  );
}

function LiveUpdates({ onChange }: { onChange: () => void }) {
  useEffect(() => {
    const source = new EventSource('/api/events');
    let timer = 0;
    source.onmessage = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(onChange, 350);
    };
    return () => {
      source.close();
      window.clearTimeout(timer);
    };
  }, [onChange]);
  return null;
}

/**
 * Kerangka semua halaman setelah login: satu kolom selebar HP di tengah layar.
 * Halaman tab (Beranda, Log) dapat ruang kosong di bawah buat nav; halaman dorong ngatur
 * jarak bawahnya sendiri. Jarak atas (safe area) diurus header tiap halaman (`safe-top`).
 */
function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const withNav = showsBottomNav(pathname);
  return (
    <>
      <div
        // relative: patokan halaman yang lagi keluar (popLayout); overflow-x-clip: ga ada geser samping pas transisi.
        className={`relative mx-auto min-h-dvh w-full max-w-md overflow-x-clip ${
          withNav ? 'pb-[calc(env(safe-area-inset-bottom)+7.5rem)]' : ''
        }`}
      >
        {children}
      </div>
      <BottomNav />
    </>
  );
}

/** 0 = halaman tab (Beranda, Log), 1 = halaman dorong yang masuk ke dalam. */
const depthOf = (path: string) => (path === '/' || path === '/activity' ? 0 : 1);

// Kurva dorong ala iOS. Halaman di bawah geser dikit (30%), bukan ikut keluar penuh.
const PUSH = { type: 'tween', duration: 0.42, ease: [0.32, 0.72, 0, 1] } as const;
const slide = {
  // d: 1 = masuk ke dalam, -1 = balik, 0 = pindah tab (tanpa animasi).
  enter: (d: number) => ({ x: d > 0 ? '100%' : d < 0 ? '-30%' : 0 }),
  center: { x: 0, transition: PUSH },
  // Yang keluar pas masuk ada di bawah (z -1); yang keluar pas balik ada di atas.
  exit: (d: number) =>
    d === 0
      ? { opacity: 0, transition: { duration: 0 } }
      : { x: d > 0 ? '-30%' : '100%', zIndex: d > 0 ? -1 : 1, transition: PUSH },
};

/**
 * Transisi halaman kayak app native: halaman dalam masuk dari kanan nimpa halaman sebelumnya,
 * balik kebalikannya. Pindah tab langsung ganti. `useOutlet` dibekuin per halaman sama
 * AnimatePresence, jadi halaman yang lagi keluar tetap nampilin isinya sendiri.
 */
function PageStack() {
  const location = useLocation();
  const outlet = useOutlet();
  const reduce = useReducedMotion();
  const depth = depthOf(location.pathname);
  // Arah dihitung sekali per navigasi, biar render ulang di tengah animasi ga ngubah arahnya.
  const last = useRef({ key: location.key, depth, dir: 0 });
  // Posisi scroll tiap entri riwayat, plus posisi pas navigasi ini dimulai.
  const scrolls = useRef(new Map<string, number>());
  const from = useRef(0);
  if (last.current.key !== location.key) {
    from.current = window.scrollY;
    scrolls.current.set(last.current.key, from.current);
    last.current = { key: location.key, depth, dir: Math.sign(depth - last.current.depth) };
  }
  const dir = reduce ? 0 : last.current.dir;

  useEffect(() => {
    // Scroll diurus di sini, bukan sama browser, biar ga rebutan pas tombol back. Scroll
    // anchoring juga dimatiin: tanpa itu, posisi yang dibalikin kegeser pas halaman yang keluar dicopot.
    history.scrollRestoration = 'manual';
    document.documentElement.style.overflowAnchor = 'none';
  }, []);

  // Halaman baru mulai dari atas, halaman yang dibalikin inget posisinya. Halaman yang lagi
  // keluar digeser sebanyak scroll-nya berubah, jadi kelihatan diam di tempat selama animasi.
  useLayoutEffect(() => {
    const to = scrolls.current.get(location.key) ?? 0;
    const shift = to - from.current;
    if (!shift) return;
    window.scrollTo(0, to);
    for (const page of document.querySelectorAll<HTMLElement>('[data-page]')) {
      if (page.dataset.page !== location.pathname) page.style.marginTop = `${shift}px`;
    }
  }, [location.key, location.pathname]);
  return (
    <AnimatePresence initial={false} mode="popLayout" custom={dir}>
      <motion.div
        key={location.pathname}
        data-page={location.pathname}
        custom={dir}
        variants={slide}
        initial="enter"
        animate="center"
        exit="exit"
        className="min-h-dvh bg-background"
      >
        {outlet}
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [status, setStatus] = useState<'loading' | 'anon' | 'ready'>('loading');
  const [tick, setTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setBoot(data);
      setStatus('ready');
      setTick((value) => value + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setBoot(null);
        setStatus('anon');
        return;
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    void refresh().catch(() => setStatus('anon'));
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setBoot(null);
    setStatus('anon');
  }, []);

  return (
    <BrowserRouter>
      <FestiveLayer />
      <AppToaster />
      <Routes>
        <Route
          path="/login"
          element={status === 'ready' ? <Navigate to={nextPath()} replace /> : <Login onLogin={refresh} />}
        />
        {status === 'loading' && <Route path="*" element={<Splash />} />}
        {status === 'anon' && <Route path="*" element={<RememberAndLogin />} />}
        {status === 'ready' && boot && (
          <Route
            element={
              <AppContext.Provider value={{ boot, refresh, logout, tick }}>
                <LiveUpdates onChange={() => void refresh().catch(() => undefined)} />
                <AppLayout>
                  <PageStack />
                </AppLayout>
              </AppContext.Provider>
            }
          >
            <Route path="/" element={<Home />} />
            <Route path="/bills/new" element={<NewBill />} />
            <Route path="/bills/:id" element={<BillDetail />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        )}
      </Routes>
    </BrowserRouter>
  );
}
