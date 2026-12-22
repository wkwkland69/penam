import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/motion/button';
import { Input } from '@/components/motion/input';
import { EASE_DRAWER } from '@/lib/ease';
import Avatar from '../components/Avatar';
import { api, ApiError } from '../lib/api';
import { nextPath } from '../lib/nextPath';
import NamePicker from '../components/NamePicker';
import { TreeTrio } from '../festive/Ornaments';
import { useFestive } from '../festive/season';

const LAST_NAME_KEY = 'p6_last_name';

function rememberName(name: string) {
  try {
    localStorage.setItem(LAST_NAME_KEY, name.trim());
  } catch {
    // Mode private: ga usah diinget.
  }
}

function lastName(): string {
  try {
    return localStorage.getItem(LAST_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function Login({ onLogin }: { onLogin: () => Promise<void> }) {
  const navigate = useNavigate();
  const [name, setName] = useState(lastName);
  // Layar pilih nama: kebuka sendiri kalau belum ada nama yang diinget.
  const [picking, setPicking] = useState(false);
  const reduce = useReducedMotion();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const festive = useFestive();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Pilih nama dulu, biar tau siapa.');
      return;
    }
    setBusy(true);
    try {
      await api.login(name, password);
      rememberName(name);
      await onLogin();
      navigate(nextPath(), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ga bisa masuk. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  function pick(next: string) {
    // Fokus harus di event tap yang sama biar keyboard HP langsung nongol,
    // jadi kolom password dipastiin udah ada di layar sebelum difokus.
    flushSync(() => {
      setName(next);
      setError('');
      setPicking(false);
    });
    if (next) passwordRef.current?.focus();
  }

  const garland = <div className="p6-garland fixed inset-x-0 top-0 z-30 !m-0" aria-hidden="true" />;

  if (!name) {
    return (
      <>
        {garland}
        {festive.active && <TreeTrio className="mx-auto -mb-2 mt-[calc(env(safe-area-inset-top)+1.5rem)] h-[4.5rem] w-auto" />}
        <NamePicker
          value=""
          onPick={pick}
          intro={
            <>
              <b className="font-display text-base font-semibold text-foreground">P6</b> · Split bill circle penam.
              Foto struk, bagi sesuai jam main.
            </>
          }
        />
      </>
    );
  }

  return (
    <>
      {garland}
      <div className="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8">
        <form onSubmit={submit} className="flex flex-col items-center pt-[max(3rem,19dvh)]">
          {/* Topi Santa di avatar nongol ke atas, jadi pohonnya dikasih jarak. */}
          {festive.active && <TreeTrio className="mb-10 h-[4.5rem] w-auto" />}
          <Avatar name={name} size={88} className="!text-[22px]" />
          <h1 className="mt-4 max-w-full truncate font-display text-[28px] font-semibold leading-[34px] tracking-[-0.02em]">
            Halo, {name}
          </h1>
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="mt-2 min-h-10 max-w-full cursor-pointer truncate rounded-full px-3 text-[15px] leading-5 text-muted-foreground underline underline-offset-2"
          >
            Bukan {name}? Ganti nama
          </button>
          {/* Biar password manager HP tetap tau username-nya. */}
          <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />

          <Input
            ref={passwordRef}
            type="password"
            value={password}
            onChange={setPassword}
            error={Boolean(error)}
            leftIcon={<Lock aria-hidden />}
            aria-label="Password bareng"
            placeholder="password circle"
            autoComplete="current-password"
            enterKeyHint="go"
            className="mt-4 w-full"
            classNames={{ field: 'h-12 border-border-strong', leftIcon: 'left-5', input: 'pl-12' }}
          />

          {error && (
            <p role="alert" className="mt-3 w-full px-1 text-sm leading-5 text-error">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="mt-3 w-full" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            {busy ? 'Masuk…' : 'Masuk'}
          </Button>

          <p className="mt-4 text-center text-[13px] leading-5 text-muted-foreground">
            Password-nya satu buat semua. Tanya yang ngajak main.
          </p>
        </form>
      </div>

      <AnimatePresence>
        {picking && (
          <motion.div
            key="picker"
            className="fixed inset-0 z-20 overflow-y-auto bg-background"
            initial={reduce ? { opacity: 0 } : { y: '104%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '104%' }}
            transition={reduce ? { duration: 0.15 } : { duration: 0.5, ease: EASE_DRAWER }}
          >
            <NamePicker value={name} onPick={pick} onBack={() => setPicking(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
