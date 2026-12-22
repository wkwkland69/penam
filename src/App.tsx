import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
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
        className={`mx-auto min-h-dvh w-full max-w-md ${
          withNav ? 'pb-[calc(env(safe-area-inset-bottom)+7.5rem)]' : ''
        }`}
      >
        {children}
      </div>
      <BottomNav />
    </>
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
                  <Outlet />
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
