import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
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

  return (
    <>
    <div className="p6-garland fixed inset-x-0 top-0 z-10 !m-0" aria-hidden="true" />
    <div className="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 pb-8">
      <div className="mb-7">
        {festive.active && (
          <TreeTrio className="-ml-1 mb-2 h-[4.5rem] w-auto" />
        )}
        <h1 className="num text-5xl font-black leading-none tracking-tighter">P6</h1>
        <p className="mt-2 text-sm leading-relaxed text-soft">
          Split bill circle penam. Foto struk, bagi sesuai jam main.
        </p>
      </div>

      <form onSubmit={submit}>
        <NamePicker
          value={name}
          onChange={(next) => {
            setName(next);
            setError('');
            // Fokus harus di event tap yang sama biar keyboard HP langsung nongol.
            if (next) passwordRef.current?.focus();
          }}
        />

        <label className="mt-3 block">
          <span className="label">Password bareng</span>
          <span className="relative block">
            <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
            <input
              ref={passwordRef}
              className="field pl-9"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="password circle"
              autoComplete="current-password"
              enterKeyHint="go"
            />
          </span>
        </label>

        {error && <p className="mt-3 text-xs text-danger">{error}</p>}

        <button type="submit" className="btn btn-primary mt-4 w-full" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : null}
          {busy ? 'Masuk…' : 'Masuk'}
        </button>

        <p className="mt-4 text-center text-[0.7rem] leading-relaxed text-soft">
          Belum ada di daftar? Ketik namanya, akun langsung kebikin. Password-nya satu buat semua.
        </p>
      </form>
    </div>
    </>
  );
}
