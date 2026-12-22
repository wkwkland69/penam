import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Camera, Clock3, Home, Pencil, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/motion/button';
import { useScrollLock } from '@/lib/scroll-lock';
import { cn } from '@/lib/utils';

const OPEN_EVENT = 'p6-catat-open';

/** Buka menu Catat (Scan struk / Isi manual) dari mana aja, mis. tombol di keadaan kosong. */
export function openCatatMenu(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Nav bawah cuma ada di halaman tab; halaman dorong (detail, catat, gue) pakai tombol balik. */
export function showsBottomNav(pathname: string): boolean {
  return pathname === '/' || pathname === '/activity';
}

// Pegas yang sedikit mantul, setara kurva cubic-bezier(.34,1.56,.64,1) di prototype.
const BLOOM = { type: 'spring', stiffness: 420, damping: 26, mass: 0.8 } as const;

const OPTIONS = [
  {
    to: '/bills/new',
    title: 'Scan struk',
    hint: 'Foto, JARVIS yang baca',
    icon: Camera,
    primary: true,
  },
  {
    to: '/bills/new?manual=1',
    title: 'Isi manual',
    hint: 'Ketik item sendiri',
    icon: Pencil,
    primary: false,
  },
] as const;

function Tab({ to, end, label, icon: Icon }: { to: string; end?: boolean; label: string; icon: typeof Home }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'press flex min-h-11 flex-1 flex-col items-center gap-1 rounded-2xl text-xs leading-4',
          isActive ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={22} strokeWidth={isActive ? 2.1 : 1.8} aria-hidden />
          {label}
        </>
      )}
    </NavLink>
  );
}

export default function BottomNav() {
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const visible = showsBottomNav(pathname);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Pindah halaman = menu nutup.
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      fabRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    // Keyboard langsung masuk ke pilihan pertama.
    panelRef.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useScrollLock(open && visible);

  if (!visible) return null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="dim"
            className="fixed inset-0 z-40 bg-[rgb(11_11_11/0.36)] backdrop-blur-[2px] dark:bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        )}
        {open && (
          <div
            key="panel"
            className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+128px)] z-[41] mx-auto w-full max-w-md px-6"
          >
            <motion.div
              ref={panelRef}
              id={panelId}
              role="group"
              aria-label="Catat tagihan"
              className="pointer-events-auto flex gap-2.5 rounded-[28px] border border-border bg-background p-2.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.35)]"
              // Mekar dari tombol Catat di bawahnya.
              style={{ transformOrigin: '50% calc(100% + 70px)' }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 60, scale: 0.15 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.4 }}
              transition={reduce ? { duration: 0.15 } : { ...BLOOM, opacity: { duration: 0.18 } }}
            >
              {OPTIONS.map((option, index) => {
                const Icon = option.icon;
                return (
                  <motion.div
                    key={option.to}
                    className="flex min-w-0 flex-1"
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduce ? { duration: 0 } : { ...BLOOM, delay: 0.08 + index * 0.06 }}
                  >
                    <Link
                      to={option.to}
                      onClick={() => setOpen(false)}
                      className="press flex min-w-0 flex-1 flex-col items-start gap-2.5 rounded-[20px] border border-border bg-card p-3.5 text-left text-foreground"
                    >
                      <span
                        className={cn(
                          'flex h-11 w-11 items-center justify-center rounded-full',
                          option.primary
                            ? 'bg-primary text-primary-foreground'
                            : 'border border-border-strong bg-background text-foreground',
                        )}
                      >
                        <Icon size={20} strokeWidth={1.8} aria-hidden />
                      </span>
                      <span className="flex flex-col">
                        <b className="text-base font-semibold leading-5">{option.title}</b>
                        <small className="mt-0.5 text-xs leading-4 text-muted-foreground">{option.hint}</small>
                      </span>
                    </Link>
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-[42] border-t border-border bg-background"
      >
        <span className="p6-snowcap" aria-hidden="true" />
        <div className="mx-auto flex h-[calc(84px+env(safe-area-inset-bottom))] w-full max-w-md items-start px-2 pt-3.5">
          <Tab to="/" end label="Beranda" icon={Home} />
          {/* relative z-10: di mode Natal salju di tepi nav (p6-snowcap) ga boleh ngelewatin tombol. */}
          <div className="relative z-10 flex flex-1 flex-col items-center gap-1">
            <Button
              ref={fabRef}
              size="icon"
              pressScale={0.94}
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? 'Tutup menu catat' : 'Catat tagihan'}
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              className="-mt-11 h-16 w-16 border-[5px] border-background shadow-[0_12px_24px_-8px_rgb(0_0_0/0.5)] hover:bg-primary"
            >
              <motion.span
                className="flex"
                animate={{ rotate: open ? 135 : 0 }}
                transition={reduce ? { duration: 0 } : BLOOM}
              >
                <Plus size={26} strokeWidth={1.8} aria-hidden />
              </motion.span>
            </Button>
            <span className="text-xs font-semibold leading-4 text-foreground" aria-hidden="true">
              Catat
            </span>
          </div>
          <Tab to="/activity" label="Log" icon={Clock3} />
        </div>
      </nav>
    </>
  );
}
