import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ChevronRight, Loader2, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../App';
import PageHeader from '../components/PageHeader';
import Avatar from '../components/Avatar';
import PayoutForm from '../components/PayoutForm';
import { BottomSheet } from '@/components/motion/bottom-sheet';
import { BouncyAccordion } from '@/components/motion/bouncy-accordion';
import { Button } from '@/components/motion/button';
import { Input } from '@/components/motion/input';
import { Switch } from '@/components/motion/switch';
import { ApiError, api } from '../lib/api';
import { rupiah } from '../lib/format';
import { useFestive } from '../festive/season';

type SheetKey = 'name' | 'payout' | 'members';

const ROW = 'h-auto min-h-14 w-full justify-between gap-3 px-4 py-2.5 text-base font-normal';
const STACK_MAX = 5;

/** Sheet "auto height" dengan judul + tombol Tutup sendiri. */
function Sheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      snapPoints={['auto']}
      labels={{ label: title, close: 'Tutup' }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold leading-[26px] tracking-[-0.02em]">{title}</h2>
        <Button variant="secondary" className="px-3.5 text-xs" onClick={onClose}>
          Tutup
        </Button>
      </div>
      {description && <p className="mb-3 text-sm leading-5 text-muted-foreground">{description}</p>}
      {children}
    </BottomSheet>
  );
}

export default function Profile() {
  const { boot, refresh, logout } = useApp();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [opened, setOpened] = useState(0);
  const [name, setName] = useState(boot.me.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const festive = useFestive();

  const myBills = boot.bills.filter((bill) => bill.myStatus !== 'none');
  const payout = boot.me.payout;
  const close = () => setSheet(null);

  function open(key: SheetKey) {
    if (key === 'name') {
      setName(boot.me.name);
      setError('');
    }
    setOpened((count) => count + 1);
    setSheet(key);
  }

  async function saveName(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || name.trim() === boot.me.name) {
      close();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.renameUser(boot.me.id, name.trim());
      await refresh();
      close();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal ganti nama.');
    } finally {
      setBusy(false);
    }
  }

  const accordion = (id: string, title: string, description: ReactNode) => (
    <BouncyAccordion
      items={[{ id, title, description }]}
      classNames={{
        item: '!rounded-2xl border border-border bg-transparent',
        trigger: 'px-4',
        title: 'font-normal',
        content: '[&>div]:px-4 [&>div]:pb-4',
      }}
    />
  );

  return (
    <div className="pb-10">
      <PageHeader
        title="Gue"
        // Dibuka langsung dari alamatnya: ga ada riwayat buat balik, jadi ke Beranda.
        onBack={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
      />

      <div className="mt-4 flex flex-col px-4">
        <Button
          variant="outline"
          pressScale={0.99}
          className="h-auto w-full justify-start gap-3 rounded-2xl px-4 py-3 text-left"
          onClick={() => open('name')}
        >
          <Avatar name={boot.me.name} size={56} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-xl font-semibold leading-[26px]">{boot.me.name}</span>
            <span className="block text-[13px] font-normal leading-[18px] text-muted-foreground">
              {myBills.length} tagihan · tap buat ganti nama
            </span>
          </span>
          <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-muted-foreground" aria-hidden />
        </Button>

        <dl className="mt-4 grid grid-cols-2 gap-2.5">
          {[
            ['Belum lo bayar', boot.unpaidTotal],
            ['Belum balik ke lo', boot.owedToMe],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-2xl border border-border px-3.5 py-3">
              <dt className="text-[13px] leading-[18px] text-muted-foreground">{label}</dt>
              <dd className="num mt-1 truncate text-base font-semibold leading-[22px]">{rupiah(value as number)}</dd>
            </div>
          ))}
        </dl>

        <Button
          variant="outline"
          pressScale={0.99}
          className={`${ROW} mt-4 rounded-2xl`}
          onClick={() => open('payout')}
        >
          <span className="shrink-0">Rekening</span>
          <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <span className="truncate">
              {payout ? (
                <>
                  {payout.bank} · <span className="num">{payout.number}</span>
                </>
              ) : (
                'Belum diisi'
              )}
            </span>
            <ChevronRight size={18} strokeWidth={1.8} className="shrink-0" aria-hidden />
          </span>
        </Button>
        <p className="mt-2 px-4 text-[13px] leading-[18px] text-muted-foreground">
          Muncul di tagihan yang lo talangin.
        </p>

        <div className="mt-4 overflow-hidden rounded-2xl border border-border">
          <Button
            variant="ghost"
            pressScale={1}
            className={`${ROW} rounded-none text-foreground`}
            onClick={() => open('members')}
          >
            <span>Member circle</span>
            <span className="flex items-center gap-2 text-muted-foreground">
              <span className="flex items-center -space-x-1.5">
                {boot.users.slice(0, STACK_MAX).map((user) => (
                  <Avatar key={user.id} name={user.name} size={26} className="ring-2 ring-background" />
                ))}
              </span>
              {boot.users.length > STACK_MAX && (
                <span className="num text-xs">+{boot.users.length - STACK_MAX}</span>
              )}
              <ChevronRight size={18} strokeWidth={1.8} aria-hidden />
            </span>
          </Button>
          {festive.season && (
            <label className="ml-4 flex min-h-14 cursor-pointer items-center gap-3 border-t border-border py-2.5 pr-4">
              <span className="min-w-0 flex-1">
                <span className="block text-base leading-[22px]">Mode Natal</span>
                <span className="block text-[13px] leading-[18px] text-muted-foreground">
                  Salju, Santa, sama lampu di tombol. Mati sendiri abis 6 Januari.
                </span>
              </span>
              <Switch checked={festive.active} onCheckedChange={festive.setEnabled} ariaLabel="Mode Natal" />
            </label>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {accordion(
            'rules',
            'Aturan main',
            <ul className="space-y-1">
              <li>Ga ada admin. Semua bisa bikin, ubah, hapus.</li>
              <li>Tiap perubahan masuk log.</li>
              <li>Tandain lunas tanpa bukti. Jujur aja.</li>
              <li>Tagihan dihapus tetap nyimpen jejak.</li>
            </ul>,
          )}
          {accordion(
            'password',
            'Password bareng',
            'Satu password buat semua. Kalau ada temen baru, kasih tau langsung, jangan disebar ke luar circle.',
          )}
        </div>

        <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={() => void logout()}>
          <LogOut size={16} aria-hidden /> Keluar
        </Button>
      </div>

      <Sheet open={sheet === 'name'} onClose={close} title="Ganti nama">
        <form onSubmit={saveName} className="flex flex-col gap-3">
          <Input label="Nama lo" value={name} onChange={setName} autoFocus error={error || undefined} />
          <p className="px-1 text-[13px] leading-[18px] text-muted-foreground">
            Nama ini yang muncul di semua tagihan sama log.
          </p>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Simpan nama
          </Button>
        </form>
      </Sheet>

      <Sheet
        open={sheet === 'payout'}
        onClose={close}
        title="Rekening gue"
        description="Muncul di tagihan yang lo talangin."
      >
        {/* key: isian selalu mulai dari yang kesimpen tiap sheet dibuka. */}
        <PayoutForm key={opened} onDone={close} />
      </Sheet>

      <Sheet open={sheet === 'members'} onClose={close} title="Member circle">
        <ul className="rounded-2xl border border-border px-4">
          {boot.users.map((user) => (
            <li key={user.id} className="flex min-h-14 items-center gap-3 border-t border-border py-2 first:border-t-0">
              <Avatar name={user.name} size={36} tone={user.id === boot.me.id ? 'accent' : 'ink'} />
              <span className="min-w-0 flex-1 truncate text-base">{user.name}</span>
              {user.id === boot.me.id && <span className="text-[13px] text-muted-foreground">lo</span>}
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
