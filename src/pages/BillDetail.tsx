import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_OUT } from '@/lib/ease';
import {
  ChevronRight,
  Clock,
  History,
  Info,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Share,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  BillDetail as BillDetailType,
  BillItemDetail,
  ItemCategory,
  ItemInput,
  ParticipantDetail,
  SplitMode,
} from '../../shared/types';
import { useApp } from '../App';
import { cleanPortions, resolveSharedUsers, stepMinutes } from '../../shared/split';
import { AnimatedNumber } from '@/components/motion/animated-number';
import { Button } from '@/components/motion/button';
import { Checkbox } from '@/components/motion/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/motion/dropdown-menu';
import { Input } from '@/components/motion/input';
import { MorphingModal } from '@/components/motion/morphing-modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/motion/select';
import { Switch } from '@/components/motion/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { GlassSlideToConfirm } from '@/components/liquid-glass/glass-slide-to-confirm';
import { pullPage, sweepFrom, sweepPage, type SweepFrom } from '@/components/liquid-glass/glass-sweep';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useScrollLock } from '@/lib/scroll-lock';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import Avatar from '../components/Avatar';
import DateField from '../components/DateField';
import PageHeader from '../components/PageHeader';
import { celebrate } from '../festive/celebrate';
import PortionPicker from '../components/PortionPicker';
import MyShareCard from '../components/MyShareCard';
import ShareLink, { DetailSheet } from '../components/ShareLink';
import PayoutCard from '../components/PayoutCard';
import StatusBadge from '../components/StatusBadge';
import StatusStamp from '../components/StatusStamp';
import ActivityList from '../components/ActivityList';
import LocationMap from '../components/LocationMap';
import { ApiError, api } from '../lib/api';
import {
  categoryLabel,
  dateLabel,
  minutesLabel,
  modeLabel,
  percent,
  relativeLabel,
  rupiah,
  typeLabel,
} from '../lib/format';

const CATEGORIES: ItemCategory[] = [
  'table',
  'package',
  'drink',
  'food',
  'tax',
  'service',
  'discount',
  'other',
];

const MODES: { key: SplitMode; label: string }[] = [
  { key: 'table_minutes', label: 'Jam main' },
  { key: 'equal', label: 'Rata' },
  { key: 'assigned', label: 'Solo' },
  { key: 'shared', label: 'Sharing' },
  { key: 'portions', label: 'Per porsi' },
];

const GROUP = 'divide-y divide-border overflow-hidden rounded-2xl border border-border';
// Baris yang bisa di-tap di dalam kartu: Button beUI yang dibikin selebar baris.
const ROW_BUTTON =
  'h-auto min-h-[52px] w-full justify-start gap-3 rounded-none px-4 py-2.5 text-left text-base font-normal text-foreground hover:bg-card focus-visible:-outline-offset-2';
const FIELD_LABEL = 'px-1 text-sm font-medium';

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
      <dt className={cn('shrink-0', strong && 'font-medium')}>{label}</dt>
      <dd className={cn('flex min-w-0 items-center justify-end gap-2 text-right', !strong && 'text-muted-foreground')}>
        {children}
      </dd>
    </div>
  );
}

function Choice({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-11">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-56 overflow-y-auto">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const CATEGORY_OPTIONS = CATEGORIES.map((value) => ({ value, label: categoryLabel(value) }));

/** Foto struk layar penuh; tap fotonya buat gedein/kecilin. */
function PhotoViewer({ url, open, onClose }: { url: string; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  useFocusTrap(open, ref, { onEscape: onClose });
  useScrollLock(open);
  useEffect(() => {
    if (!open) setZoomed(false);
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Foto struk"
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex flex-col bg-black/95 text-white"
    >
      <div className="safe-top px-4">
        <Button
          variant="ghost"
          size="icon"
          className="mt-3 h-10 w-10 border border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          onClick={onClose}
          aria-label="Tutup"
        >
          <X size={20} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <Button
          variant="ghost"
          pressScale={1}
          className={cn(
            'h-auto rounded-none p-0 hover:bg-transparent',
            zoomed ? 'w-[220%] cursor-zoom-out' : 'h-full w-full cursor-zoom-in',
          )}
          onClick={() => setZoomed((value) => !value)}
          aria-pressed={zoomed}
        >
          <img
            src={url}
            alt="Foto struk"
            className={zoomed ? 'w-full' : 'max-h-full max-w-full object-contain'}
          />
        </Button>
      </div>
      <div className="flex flex-col items-center gap-1 px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] text-[13px] text-white/60">
        <p>tap buat gedein</p>
        <a href={url} target="_blank" rel="noreferrer" className="flex min-h-10 items-center underline underline-offset-4">
          Buka di tab baru
        </a>
      </div>
    </div>,
    document.body,
  );
}

function ItemEditor({
  item,
  bill,
  busy,
  onPatch,
  onDelete,
}: {
  item: BillItemDetail;
  bill: BillDetailType;
  busy: boolean;
  onPatch: (patch: Partial<ItemInput>, alsoItemIds?: string[]) => void;
  onDelete: (close: () => void) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [total, setTotal] = useState(item.total);
  const [category, setCategory] = useState<ItemCategory>(item.category);
  const [mode, setMode] = useState<SplitMode>(item.splitMode);
  const [assigned, setAssigned] = useState(item.assignedUserId ?? '');
  const participantIds = bill.participants.map((participant) => participant.user.id);
  const [shared, setShared] = useState<string[]>(
    item.sharedUserIds.length > 0 ? item.sharedUserIds : participantIds,
  );
  const sharedSelected = shared.filter((id) => participantIds.includes(id));
  const [noTax, setNoTax] = useState(item.noTax);
  const [portions, setPortions] = useState<Record<string, number>>(item.portions ?? {});
  const portionsClean = cleanPortions(portions, participantIds);
  // Item lain yang masuk hitungan (bukan pajak/service/diskon) buat nerapin jatah yang sama.
  const otherItems = bill.items.filter(
    (other) => other.id !== item.id && !['tax', 'service', 'discount'].includes(other.category),
  );
  const [targets, setTargets] = useState<string[]>(() =>
    otherItems.filter((other) => other.category === item.category).map((other) => other.id),
  );
  const assignedName = item.assignedUserId
    ? bill.participants.find((p) => p.user.id === item.assignedUserId)?.user.name
    : null;

  function toggleShared(userId: string) {
    setShared((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  }

  function save() {
    onPatch({
      name,
      total,
      category,
      splitMode:
        mode === 'table_minutes' && category !== 'table' && category !== 'package'
          ? 'equal'
          : mode,
      assignedUserId: mode === 'assigned' ? assigned || null : null,
      sharedUserIds: mode === 'shared' ? resolveSharedUsers(shared, participantIds) : null,
      portions: mode === 'portions' ? portionsClean : null,
      noTax,
    }, mode === 'portions' ? targets : undefined);
    setOpen(false);
  }

  const modes =
    category === 'table' || category === 'package'
      ? MODES
      : MODES.filter((entry) => entry.key !== 'table_minutes');

  return (
    <li>
      <Button variant="ghost" pressScale={0.99} className={ROW_BUTTON} onClick={() => setOpen(true)}>
        <span className="min-w-0 flex-1">
          <span className="sr-only">Ubah item </span>
          <span className="block truncate text-[15px] font-medium leading-[22px]">{item.name}</span>
          <span className="block truncate text-xs leading-[18px] text-muted-foreground">
            {categoryLabel(item.category)} · {modeLabel(item.splitMode)}
            {assignedName ? ` · ${assignedName}` : ''}
            {item.splitMode === 'shared'
              ? item.sharedUserIds.length > 0
                ? ` · ${item.sharedUserIds.length} orang`
                : ' · semua'
              : ''}
            {item.splitMode === 'portions'
              ? ` · ${Object.values(item.portions).reduce((a, b) => a + b, 0)} porsi`
              : ''}
            {item.noTax ? ' · tanpa pajak' : ''}
          </span>
        </span>
        <span className="num shrink-0 text-[15px] font-semibold">{rupiah(item.total)}</span>
        <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
      </Button>

      <DetailSheet open={open} onClose={() => setOpen(false)} title={item.name}>
        <Input label="Nama" value={name} onChange={setName} placeholder="Nama item" />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Harga"
            type="number"
            inputMode="numeric"
            min={0}
            value={String(total)}
            onChange={(value) => setTotal(Number(value) || 0)}
            leftIcon={<span className="num text-sm">Rp</span>}
            classNames={{ input: 'num' }}
          />
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Kategori</span>
            <Choice value={category} onChange={(value) => setCategory(value as ItemCategory)} options={CATEGORY_OPTIONS} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Cara bagi</span>
          <Tabs value={mode} onValueChange={(value) => setMode(value as SplitMode)}>
            <TabsList
              aria-label="Cara bagi"
              className="grid w-full gap-0 border border-border p-1"
              style={{ gridTemplateColumns: `repeat(${modes.length}, minmax(0, 1fr))` }}
            >
              {modes.map((entry) => (
                <TabsTrigger key={entry.key} value={entry.key} className="h-9 w-full px-1 text-[13px]">
                  {entry.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {mode === 'assigned' && (
          <Choice
            value={assigned}
            onChange={setAssigned}
            placeholder="Pilih orang"
            options={[
              { value: '', label: 'Pilih orang' },
              ...bill.participants.map((p) => ({ value: p.user.id, label: p.user.name })),
            ]}
          />
        )}
        {mode === 'shared' && (
          <div>
            <ul className={GROUP}>
              {bill.participants.map((participant) => (
                <li key={participant.id}>
                  <Checkbox
                    className="flex min-h-12 w-full px-4"
                    label={participant.user.name}
                    checked={sharedSelected.includes(participant.user.id)}
                    onCheckedChange={() => toggleShared(participant.user.id)}
                  />
                </li>
              ))}
            </ul>
            <p className="mt-2 px-4 text-xs text-muted-foreground">
              {sharedSelected.length === 0
                ? 'Belum milih siapa-siapa — nanti dibagi rata semua.'
                : `Dibagi ke ${sharedSelected.length} dari ${bill.participants.length} peserta`}
            </p>
          </div>
        )}
        {mode === 'portions' && (
          <PortionPicker
            people={bill.participants.map((p) => ({ id: p.user.id, name: p.user.name }))}
            value={portionsClean}
            total={total}
            onChange={setPortions}
            targets={otherItems.map((other) => ({ key: other.id, label: other.name }))}
            selectedTargets={targets}
            onToggleTarget={(key) =>
              setTargets((current) =>
                current.includes(key) ? current.filter((id) => id !== key) : [...current, key],
              )
            }
          />
        )}
        {!['tax', 'service', 'discount'].includes(category) && (
          <div className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-border px-4">
            <span aria-hidden>Tanpa pajak & service</span>
            <Switch checked={noTax} onCheckedChange={setNoTax} ariaLabel="Tanpa pajak & service" />
          </div>
        )}

        <Button
          size="lg"
          className="w-full"
          onClick={save}
          disabled={busy || (mode === 'portions' && Object.keys(portionsClean).length === 0)}
        >
          Simpan
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="w-full text-danger"
          onClick={() => onDelete(() => setOpen(false))}
          disabled={busy}
        >
          <Trash2 size={16} /> Hapus item
        </Button>
      </DetailSheet>
    </li>
  );
}

// Belokan halaman pas lunas: cincin warna keluar dari ujung geseran, nilainya sama kayak
// LANDING_TURN di demo Liquid Glass (bilalgursen/liquid-glass, src/site/landing-turn.ts),
// cuma jeda sebelum gelombangnya dipendekin (bawaan: condong 1500 ms, beat 380, snap 700).
const PAY_TURN = {
  from: 'center' as SweepFrom,
  tune: { edge: 30, tones: 0.15, linger: 0.3, sink: 1, gather: 400, beat: 0, snap: 300 },
};

/** Urutan tab di detail tagihan, buat lebar kolom tab yang aktif. */
const DETAIL_TABS = ['summary', 'people', 'items', 'log'];

/** Nama tab yang aktif: muncul dari blur sambil geser dikit, nyusul kolomnya yang melebar. */
function TabLabel({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="truncate text-[13px]"
      initial={reduce ? false : { opacity: 0, x: -6, filter: 'blur(4px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.35, delay: 0.06, ease: EASE_OUT }}
    >
      {children}
    </motion.span>
  );
}

/** Halaman ikut condong ke geseran selama ditarik (`pullPage`), sebelum gelombangnya lewat. */
function PullsPage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const slider = ref.current?.querySelector('[role="slider"]');
    if (slider) return pullPage(slider, PAY_TURN.from);
  }, []);
  return (
    <div ref={ref} data-pay-slide="">
      {children}
    </div>
  );
}

export default function BillDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { boot, refresh, tick } = useApp();

  const [bill, setBill] = useState<BillDetailType | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editTitle, setEditTitle] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editMinutes, setEditMinutes] = useState(0);
  const [editPayer, setEditPayer] = useState('');

  const [newItem, setNewItem] = useState<{ name: string; total: number; category: ItemCategory }>({
    name: '',
    total: 0,
    category: 'drink',
  });
  const [personName, setPersonName] = useState('');
  const [editMinutesId, setEditMinutesId] = useState<string | null>(null);
  const [editMinutesValue, setEditMinutesValue] = useState(0);

  const [tab, setTab] = useState('summary');
  const [sheet, setSheet] = useState<'edit' | 'share' | 'person' | 'item' | 'action' | 'minutes' | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sliding, setSliding] = useState(false);
  // Konfirmasi hapus/keluarin. `askOpen` dipisah biar isinya ga kosong waktu animasi nutup.
  const [ask, setAsk] = useState<{ title: string; body?: string; label: string; run: () => void } | null>(null);
  const [askOpen, setAskOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    api
      .bill(id)
      .then((res) => {
        if (!alive) return;
        setBill(res.bill);
        setState('ready');
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) setState('missing');
        else setError(err instanceof ApiError ? err.message : 'Gagal ambil tagihan.');
      });
    return () => {
      alive = false;
    };
  }, [id, tick]);

  useEffect(() => {
    if (!bill) return;
    setEditTitle(bill.title);
    setEditVenue(bill.venue ?? '');
    setEditDate(bill.billDate);
    setEditMinutes(bill.tableMinutes);
    setEditPayer(bill.payer.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.id]);

  async function run(fn: () => Promise<{ bill: BillDetailType }>): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      const res = await fn();
      setBill(res.bill);
      void refresh().catch(() => undefined);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ada yang gagal. Coba lagi.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') {
    return (
      <div>
        <PageHeader title="Tagihan" />
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin" /> Ambil data…
        </p>
      </div>
    );
  }

  if (state === 'missing' || !bill) {
    return (
      <div>
        <PageHeader title="Tagihan" />
        <div className="flex flex-col items-center gap-2 px-4 pt-[18dvh] text-center">
          <Info size={44} strokeWidth={1.5} className="text-muted-foreground" aria-hidden />
          <h2 className="text-xl font-semibold">Tagihan ga ketemu.</h2>
          <p className="text-[15px] text-muted-foreground">Mungkin udah dihapus.</p>
          <Button size="lg" className="mt-3" onClick={() => navigate('/')}>
            Balik ke beranda
          </Button>
        </div>
      </div>
    );
  }

  const me = bill.participants.find((participant) => participant.user.id === boot.me.id);
  const viewer = bill.viewer;
  const payerPayout = boot.users.find((user) => user.id === bill.payer.id)?.payout ?? null;
  // Gue paling atas, sisanya urut abjad.
  const sortedParticipants = [...bill.participants].sort(
    (a, b) =>
      Number(b.user.id === boot.me.id) - Number(a.user.id === boot.me.id) ||
      a.user.name.localeCompare(b.user.name, 'id', { sensitivity: 'base' }),
  );
  const unpaidParticipants = sortedParticipants.filter((p) => !p.isPayer && !p.paidAt);
  const owedTotal = unpaidParticipants.reduce((sum, p) => sum + p.share.total, 0);
  const candidates = boot.users.filter(
    (user) => !bill.participants.some((participant) => participant.user.id === user.id),
  );

  async function addPerson(picked?: string) {
    const name = (picked ?? personName).trim();
    if (!name || !bill) return;
    const playMinutes = bill.type === 'billiard' ? bill.tableMinutes : 0;
    const existing = candidates.find(
      (user) => user.name.toLowerCase() === name.toLowerCase(),
    );
    const ok = await run(() =>
      api.addParticipant(
        bill.id,
        existing ? { userId: existing.id, playMinutes } : { name, playMinutes },
      ),
    );
    if (ok) {
      setPersonName('');
      setSheet(null);
      toast.success(`${name} ditambahin.`);
    }
  }

  const owes = Boolean(me && !me.isPayer);
  const needsPay = Boolean(me && !me.isPayer && !me.paidAt);
  const outsider = !me && !viewer.isPayer;

  async function setMyPaid(): Promise<boolean> {
    if (!me || !bill) return false;
    const paying = !me.paidAt;
    const ok = await run(() => api.markPaid(bill.id, me.id, paying));
    if (ok && paying) celebrate();
    return ok;
  }

  function toggleParticipantPaid(participant: ParticipantDetail) {
    if (!bill) return;
    const paying = !participant.paidAt;
    void run(() => api.markPaid(bill.id, participant.id, paying)).then((ok) => {
      if (ok && paying) celebrate(`${participant.user.name} lunas. Santa nyatet.`);
    });
  }

  function confirmFirst(next: NonNullable<typeof ask>) {
    setAsk(next);
    setAskOpen(true);
  }

  function deleteBill() {
    if (!bill) return;
    void api
      .deleteBill(bill.id)
      .then(async () => {
        await refresh().catch(() => undefined);
        navigate('/', { replace: true });
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Gagal hapus tagihan.'));
  }

  const actionPerson = bill.participants.find((p) => p.id === actionId) ?? null;
  const minutesPerson = bill.participants.find((p) => p.id === editMinutesId) ?? null;
  const typed = personName.trim();
  const matches = candidates.filter((user) => user.name.toLowerCase().includes(typed.toLowerCase()));
  const sameName = (name: string) => name.toLowerCase() === typed.toLowerCase();
  const errorLine = error ? (
    <p role="alert" className="px-1 text-sm text-danger">
      {error}
    </p>
  ) : null;
  const progress = bill.participantCount > 0 ? (bill.paidCount / bill.participantCount) * 100 : 100;

  return (
    <div className={needsPay ? 'pb-36' : 'pb-10'}>
      <PageHeader
        title={bill.title}
        subtitle={`${bill.venue ? `${bill.venue} · ` : ''}${dateLabel(bill.billDate)}`}
        right={
          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="secondary" size="icon" className="h-11 w-11 border-border-strong" aria-label="Menu tagihan">
                <MoreHorizontal size={22} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuItem className="min-h-10" onSelect={() => setSheet('share')}>
                <Share2 aria-hidden /> Bagikan link
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-10" onSelect={() => setSheet('edit')}>
                <Pencil aria-hidden /> Edit tagihan
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-10"
                tone="destructive"
                disabled={busy}
                onSelect={() =>
                  confirmFirst({
                    title: 'Hapus tagihan ini?',
                    body: 'Log-nya tetap kesimpan.',
                    label: 'Hapus tagihan',
                    run: deleteBill,
                  })
                }
              >
                <Trash2 aria-hidden /> Hapus tagihan
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <div className="mt-4 flex flex-col gap-4 px-4">
        {/* Kalau paybar ada, errornya tampil di atas slider aja (selalu kelihatan). */}
        {!needsPay && errorLine}

        {outsider && (
          <p className="flex items-center gap-2.5 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
            <Info size={18} className="shrink-0 text-muted-foreground" aria-hidden />
            Lo ga ikut di tagihan ini.
          </p>
        )}

        {owes && me && (
          <>
            <MyShareCard bill={bill} me={me} />
            {me.paidAt && (
              <Button
                variant="secondary"
                size="sm"
                className="h-10 self-center px-4"
                disabled={busy}
                onClick={() => void setMyPaid()}
              >
                Batalin tanda lunas
              </Button>
            )}
          </>
        )}

        {viewer.isPayer && (
          <section aria-label="Lo yang nalangin" className="flex flex-col items-center gap-1.5 pt-1 text-center">
            <p className="text-sm text-muted-foreground">
              {unpaidParticipants.length === 0 ? 'Udah balik semua' : 'Masih di mereka'}
            </p>
            <p className="num text-[40px] font-semibold leading-[48px]">
              <AnimatedNumber value={owedTotal} duration={0.7} startOnView={false} format={(n) => rupiah(n)} />
            </p>
            <StatusBadge tone="info" size="md">
              Lo nalangin
            </StatusBadge>
            <div
              role="progressbar"
              aria-label="Yang udah setor"
              aria-valuemin={0}
              aria-valuemax={bill.participantCount}
              aria-valuenow={bill.paidCount}
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border"
            >
              <div
                className="h-full bg-primary transition-[width] duration-500 ease-drawer"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {unpaidParticipants.length === 0
                ? 'Semua udah setor.'
                : `${bill.paidCount} dari ${bill.participantCount} udah setor`}
            </p>
            <Button size="lg" className="mt-2 w-full" onClick={() => setSheet('share')}>
              <Share size={18} aria-hidden /> Bagikan link buat nagih
            </Button>
          </section>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          {/* Tab aktif: ikon + nama, kolomnya melebar biar namanya muat. Lainnya cuma ikon. */}
          <TabsList
            aria-label="Bagian tagihan"
            className="grid h-14 w-full gap-0 border border-border p-1 transition-[grid-template-columns] duration-300 ease-out motion-reduce:transition-none"
            style={{ gridTemplateColumns: DETAIL_TABS.map((key) => (key === tab ? '1.7fr' : '1fr')).join(' ') }}
          >
            {(
              [
                ['summary', owes ? 'Struk' : 'Ringkasan', ReceiptText],
                ['people', 'Peserta', Users],
                ['items', 'Item', ListOrdered],
                ['log', 'Riwayat', History],
              ] as const
            ).map(([value, label, Icon]) => (
              <TabsTrigger
                key={value}
                value={value}
                aria-label={label}
                icon={<Icon size={22} strokeWidth={1.8} aria-hidden />}
                className="h-[46px] w-full gap-1.5 px-2"
              >
                {tab === value && <TabLabel>{label}</TabLabel>}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="summary" className="flex flex-col gap-4">
            {bill.warnings.length > 0 && (
              <div className="space-y-1 rounded-2xl border border-warning-bd bg-warning-bg px-4 py-3">
                {bill.warnings.map((warning) => (
                  <p key={warning} className="text-[13px] leading-5">
                    {warning}
                  </p>
                ))}
              </div>
            )}

            {needsPay && (
              <div className="flex flex-col gap-2">
                <p className="px-1 text-xs text-muted-foreground">
                  Transfer ke <b className="text-foreground">{bill.payer.name}</b>
                </p>
                <PayoutCard payerName={bill.payer.name} payout={payerPayout} isMe={false} />
              </div>
            )}

            <dl className={GROUP}>
              <Row label="Yang nalangin">
                <Avatar name={bill.payer.name} size={24} tone="soft" />
                <span className="truncate">{bill.payer.name}</span>
              </Row>
              <Row label="Jenis">{typeLabel(bill.type)}</Row>
              {bill.tableMinutes > 0 && (
                <Row label="Durasi meja">
                  <span className="num">{minutesLabel(bill.tableMinutes)}</span>
                </Row>
              )}
              {bill.photoUrl && (
                <Row label="Foto struk">
                  <Button
                    variant="ghost"
                    className="-mr-2 h-11 gap-2 px-2 text-base font-normal"
                    onClick={() => setPhotoOpen(true)}
                    aria-label="Lihat foto struk"
                  >
                    <img src={bill.photoUrl} alt="" className="h-9 w-9 rounded-lg border border-border object-cover" />
                    Lihat <ChevronRight size={18} aria-hidden />
                  </Button>
                </Row>
              )}
            </dl>

            <dl className={GROUP}>
              <Row label="Subtotal">
                <span className="num">{rupiah(bill.subtotal)}</span>
              </Row>
              {bill.tax > 0 && (
                <Row label="Pajak">
                  <span className="num">{rupiah(bill.tax)}</span>
                </Row>
              )}
              {bill.service > 0 && (
                <Row label="Service">
                  <span className="num">{rupiah(bill.service)}</span>
                </Row>
              )}
              {bill.discount > 0 && (
                <Row label="Diskon">
                  <span className="num text-success">− {rupiah(bill.discount)}</span>
                </Row>
              )}
              <Row label="Total tagihan" strong>
                <StatusStamp status={bill.status} mine={viewer.status} />
                <span className="num font-semibold">{rupiah(bill.total)}</span>
              </Row>
            </dl>

            {bill.notes && <p className="px-1 text-sm text-muted-foreground">“{bill.notes}”</p>}

            {viewer.isPayer && unpaidParticipants.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="px-1 font-sans text-xs font-medium text-muted-foreground">
                  {unpaidParticipants.length} belum setor
                </h2>
                <ul className={GROUP}>
                  {unpaidParticipants.map((participant) => (
                    <li key={participant.id} className="flex min-h-12 items-center justify-between gap-3 px-4">
                      <span className="truncate">{participant.user.name}</span>
                      <span className="num font-semibold">{rupiah(participant.share.total)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Yang masih harus transfer udah dapet rekeningnya di atas. */}
            {!needsPay && <PayoutCard payerName={bill.payer.name} payout={payerPayout} isMe={viewer.isPayer} />}

            {viewer.isPayer && me && <MyShareCard bill={bill} me={me} />}
          </TabsContent>

          <TabsContent value="people" className="flex flex-col gap-2">
            <p className="num px-1 text-right text-xs text-muted-foreground">
              {bill.paidCount}/{bill.participantCount} setor
            </p>
            <ul className={GROUP}>
              {sortedParticipants.map((participant) => {
                const mine = participant.user.id === boot.me.id;
                const tappable = !participant.isPayer || bill.type === 'billiard';
                const body = (
                  <>
                    <Avatar name={participant.user.name} size={36} tone={participant.isPayer ? 'accent' : 'ink'} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-medium leading-[22px]">
                        {participant.user.name}
                        {mine && <span className="font-normal text-muted-foreground"> · lo</span>}
                      </span>
                      <span className="block truncate text-[13px] leading-5 text-muted-foreground">
                        {bill.type === 'billiard'
                          ? `${minutesLabel(participant.playMinutes)} · porsi ${percent(participant.share.ratio)}`
                          : participant.isPayer
                            ? 'yang nalangin'
                            : 'bagi rata'}
                      </span>
                      {participant.paidAt && participant.paidBy && participant.paidBy.id !== participant.user.id && (
                        <span className="block truncate text-xs text-muted-foreground">
                          ditandain {participant.paidBy.name}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="num text-[15px] font-semibold">{rupiah(participant.share.total)}</span>
                      <StatusBadge tone={participant.isPayer ? 'info' : participant.paidAt ? 'success' : 'warning'}>
                        {participant.isPayer ? 'Nalangin' : participant.paidAt ? 'Lunas' : 'Belum'}
                      </StatusBadge>
                    </span>
                    {tappable ? (
                      <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <span className="w-[18px] shrink-0" aria-hidden />
                    )}
                  </>
                );
                return (
                  <li key={participant.id} className={mine ? 'bg-card' : undefined}>
                    {tappable ? (
                      <Button
                        variant="ghost"
                        pressScale={0.99}
                        className={ROW_BUTTON}
                        onClick={() => {
                          setActionId(participant.id);
                          setSheet('action');
                        }}
                      >
                        {body}
                      </Button>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-2.5">{body}</div>
                    )}
                  </li>
                );
              })}
              <li>
                <Button variant="ghost" pressScale={0.99} className={ROW_BUTTON} onClick={() => setSheet('person')}>
                  <Plus size={18} aria-hidden /> Tambah orang
                </Button>
              </li>
            </ul>
            <p className="px-4 text-xs leading-[18px] text-muted-foreground">
              Tap orangnya buat tandain lunas, ubah jam, atau keluarin.
            </p>
          </TabsContent>

          <TabsContent value="items" className="flex flex-col gap-2">
            <p className="num px-1 text-right text-xs text-muted-foreground">{bill.items.length} item</p>
            <ul className={GROUP}>
              {bill.items.map((item) => (
                <ItemEditor
                  key={item.id}
                  item={item}
                  bill={bill}
                  busy={busy}
                  onPatch={(patch, alsoItemIds) => {
                    void (async () => {
                      if (!(await run(() => api.updateItem(item.id, patch)))) return;
                      // Jatah yang sama buat item lain (mis. paket bir lain), satu per satu.
                      for (const otherId of alsoItemIds ?? []) {
                        const ok = await run(() =>
                          api.updateItem(otherId, { splitMode: 'portions', portions: patch.portions }),
                        );
                        if (!ok) return;
                      }
                    })();
                  }}
                  onDelete={(close) =>
                    confirmFirst({
                      title: `Hapus item "${item.name}"?`,
                      label: 'Hapus item',
                      run: () => {
                        close();
                        void run(() => api.deleteItem(item.id));
                      },
                    })
                  }
                />
              ))}
              <li>
                <Button variant="ghost" pressScale={0.99} className={ROW_BUTTON} onClick={() => setSheet('item')}>
                  <Plus size={18} aria-hidden /> Tambah item
                </Button>
              </li>
            </ul>
          </TabsContent>

          <TabsContent value="log" className="flex flex-col gap-2">
            <ActivityList entries={bill.activity} billId={bill.id} />
            <p className="px-4 text-xs text-muted-foreground">
              dibikin {relativeLabel(bill.createdAt)} · tiap perubahan masuk log
            </p>
          </TabsContent>

          {/* Di luar TabsContent biar petanya ga dibongkar-pasang tiap ganti tab. */}
          {bill.location && (
            <div className={tab === 'summary' ? 'mt-4' : 'hidden'}>
              <LocationMap
                lat={bill.location.lat}
                lng={bill.location.lng}
                label={bill.venue || bill.location.label}
                caption={
                  {
                    photo: 'Dari GPS foto struk',
                    receipt: 'Dari alamat di struk',
                    device: 'Dari lokasi HP',
                    manual: 'Diisi manual',
                  }[bill.location.source]
                }
              />
            </div>
          )}
        </Tabs>
      </div>

      <AnimatePresence>
        {needsPay && (
          <motion.div
            key="paybar"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-30"
            initial={false}
            animate={{ y: 0, opacity: 1 }}
            // Ditahan sebentar biar centang "lunas"-nya kelihatan dulu.
            exit={{ y: '110%', opacity: 0, transition: { delay: 0.9, duration: 0.4 } }}
          >
            <div className="mx-auto w-full max-w-md bg-gradient-to-t from-background from-60% to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-8">
              <PullsPage>
              <div className="pointer-events-auto">
                {error && (
                  <p role="alert" className="mb-2 text-center text-xs text-danger">
                    {error}
                  </p>
                )}
                <GlassSlideToConfirm
                  size="lg"
                  // Seluruh alur biru tua kayak desain: bed-nya ditimpa, labelnya putih polos.
                  shimmer={false}
                  className="text-white dark:text-white [&_[data-glass-slide=bed]]:!bg-accent [&_[data-glass-slide=label]]:!text-white"
                  fillClassName="bg-[color-mix(in_srgb,var(--accent),#000_18%)] text-accent-foreground"
                  pendingLabel="Nyimpen…"
                  successLabel="Lunas"
                  errorLabel="Gagal. Geser lagi."
                  disabled={busy && !sliding}
                  onConfirm={async () => {
                    setSliding(true);
                    try {
                      const paid = setMyPaid().then((ok) => {
                        if (!ok) throw new Error('gagal');
                      });
                      const slider = document.querySelector('[data-pay-slide] [role="slider"]');
                      // sweepPage sendiri yang nunggu jeda condongnya (`gather`); `under: null`:
                      // gelombangnya ikut nyapu geseran, bukan bolongin dia. Tanpa WebGL2/view
                      // transition atau dengan reduced motion, ga ada yang main.
                      if (slider) {
                        sweepPage({ ...sweepFrom(slider, PAY_TURN.from), under: null, tune: PAY_TURN.tune, work: paid, change: () => undefined });
                      }
                      await paid;
                    } finally {
                      setSliding(false);
                    }
                  }}
                >
                  Geser kalau udah transfer
                </GlassSlideToConfirm>
              </div>
              </PullsPage>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ShareLink
        key={bill.id}
        billId={bill.id}
        title={bill.title}
        open={sheet === 'share'}
        onClose={() => setSheet(null)}
      />

      <DetailSheet
        open={sheet === 'action' && actionPerson !== null}
        onClose={() => setSheet(null)}
        title={actionPerson?.user.name ?? 'Peserta'}
        description={
          actionPerson
            ? `${rupiah(actionPerson.share.total)} · ${actionPerson.isPayer ? 'nalangin' : actionPerson.paidAt ? 'lunas' : 'belum setor'}`
            : undefined
        }
      >
        {actionPerson && !actionPerson.isPayer && (
          <Button
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setSheet(null);
              toggleParticipantPaid(actionPerson);
            }}
          >
            {actionPerson.paidAt ? 'Batalin lunas' : 'Tandain lunas'}
          </Button>
        )}
        {actionPerson && bill.type === 'billiard' && (
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setEditMinutesId(actionPerson.id);
              setEditMinutesValue(actionPerson.playMinutes);
              setSheet('minutes');
            }}
          >
            <Clock size={18} aria-hidden /> Ubah jam
          </Button>
        )}
        {actionPerson && !actionPerson.isPayer && (
          <Button
            variant="secondary"
            size="lg"
            className="w-full text-danger"
            disabled={busy}
            onClick={() => {
              setSheet(null);
              confirmFirst({
                title: `Keluarin ${actionPerson.user.name} dari peserta?`,
                label: 'Keluarin',
                run: () => void run(() => api.removeParticipant(actionPerson.id)),
              });
            }}
          >
            Keluarin dari peserta
          </Button>
        )}
      </DetailSheet>

      <DetailSheet
        open={sheet === 'minutes' && minutesPerson !== null}
        onClose={() => setSheet(null)}
        title="Ubah jam"
        description={minutesPerson?.user.name}
      >
        <p className="num py-2 text-center text-3xl font-semibold" aria-live="polite">
          {minutesLabel(editMinutesValue)}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            className="h-12"
            disabled={editMinutesValue <= 30}
            onClick={() => setEditMinutesValue((value) => stepMinutes(value, -30, 30))}
          >
            −30m
          </Button>
          <Button variant="secondary" className="h-12" onClick={() => setEditMinutesValue((value) => stepMinutes(value, 30))}>
            +30m
          </Button>
          <Button variant="secondary" className="h-12" onClick={() => setEditMinutesValue((value) => stepMinutes(value, 60))}>
            +1j
          </Button>
        </div>
        <Button
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => {
            if (!minutesPerson) return;
            setSheet(null);
            void run(() => api.updateParticipant(minutesPerson.id, editMinutesValue));
          }}
        >
          Simpan
        </Button>
      </DetailSheet>

      <DetailSheet open={sheet === 'person'} onClose={() => setSheet(null)} title="Tambah orang">
        <Input
          value={personName}
          onChange={setPersonName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void addPerson();
            }
          }}
          placeholder="Tambah orang…"
          aria-label="Tambah orang"
          autoComplete="off"
          leftIcon={<Search />}
        />
        {(matches.length > 0 || typed) && (
          <ul className={cn(GROUP, 'max-h-64 overflow-y-auto')}>
            {matches.map((user) => (
              <li key={user.id}>
                <Button
                  variant="ghost"
                  pressScale={0.99}
                  className={ROW_BUTTON}
                  disabled={busy}
                  onClick={() => void addPerson(user.name)}
                >
                  <Avatar name={user.name} size={36} />
                  <span className="min-w-0 flex-1 truncate">{user.name}</span>
                  <Plus size={18} className="text-muted-foreground" aria-hidden />
                </Button>
              </li>
            ))}
            {typed && !candidates.some((user) => sameName(user.name)) && (
              <li>
                <Button
                  variant="ghost"
                  pressScale={0.99}
                  className={ROW_BUTTON}
                  disabled={busy}
                  onClick={() => void addPerson()}
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} aria-hidden />}
                  <span className="min-w-0 truncate">
                    {boot.users.some((user) => sameName(user.name)) ? 'Tambah' : 'Pakai nama baru:'} {typed}
                  </span>
                </Button>
              </li>
            )}
          </ul>
        )}
        {errorLine}
        <p className="px-4 text-xs leading-[18px] text-muted-foreground">
          {bill.type === 'billiard'
            ? 'Pilih dari member atau ketik nama baru. Jam main diatur lewat “ubah jam”.'
            : 'Pilih dari member atau ketik nama baru. Ikut bagi rata.'}
        </p>
      </DetailSheet>

      <DetailSheet open={sheet === 'item'} onClose={() => setSheet(null)} title="Tambah item">
        <Input
          label="Nama"
          value={newItem.name}
          onChange={(name) => setNewItem({ ...newItem, name })}
          placeholder="Nama item"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Harga"
            type="number"
            inputMode="numeric"
            min={0}
            value={String(newItem.total || '')}
            onChange={(value) => setNewItem({ ...newItem, total: Number(value) || 0 })}
            placeholder="0"
            leftIcon={<span className="num text-sm">Rp</span>}
            classNames={{ input: 'num' }}
          />
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Kategori</span>
            <Choice
              value={newItem.category}
              onChange={(category) => setNewItem({ ...newItem, category: category as ItemCategory })}
              options={CATEGORY_OPTIONS}
            />
          </div>
        </div>
        <Button
          size="lg"
          className="w-full"
          disabled={busy || !newItem.name.trim() || newItem.total <= 0}
          onClick={() => {
            void run(() =>
              api.addItem(bill.id, {
                name: newItem.name.trim(),
                category: newItem.category,
                total: newItem.total,
                splitMode:
                  newItem.category === 'table' || newItem.category === 'package'
                    ? 'table_minutes'
                    : ['tax', 'service', 'discount'].includes(newItem.category)
                      ? 'shared'
                      : 'equal',
              }),
            );
            setNewItem({ name: '', total: 0, category: 'drink' });
            setSheet(null);
          }}
        >
          <Plus size={18} aria-hidden /> Tambah
        </Button>
      </DetailSheet>

      <DetailSheet open={sheet === 'edit'} onClose={() => setSheet(null)} title="Edit tagihan">
        <Input label="Judul" value={editTitle} onChange={setEditTitle} placeholder="Judul" />
        <Input label="Tempat" value={editVenue} onChange={setEditVenue} placeholder="Tempat" />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Tanggal</span>
            <DateField dense value={editDate} onChange={setEditDate} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Yang nalangin</span>
            <Choice
              value={editPayer}
              onChange={setEditPayer}
              options={boot.users.map((user) => ({ value: user.id, label: user.name }))}
            />
          </div>
        </div>
        {bill.type === 'billiard' && (
          <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
            <p className="flex justify-between gap-2 px-1 text-sm">
              <span className="font-medium">Durasi meja</span>
              <span className="num">{minutesLabel(editMinutes)}</span>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="secondary"
                disabled={editMinutes <= 0}
                onClick={() => setEditMinutes((value) => stepMinutes(value, -30))}
              >
                −30m
              </Button>
              <Button variant="secondary" onClick={() => setEditMinutes((value) => stepMinutes(value, 30))}>
                +30m
              </Button>
              <Button variant="secondary" onClick={() => setEditMinutes((value) => stepMinutes(value, 60))}>
                +1j
              </Button>
            </div>
          </div>
        )}
        {errorLine}
        <Button
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() =>
            void run(() =>
              api.updateBill(bill.id, {
                title: editTitle,
                venue: editVenue || null,
                billDate: editDate,
                tableMinutes: bill.type === 'billiard' ? editMinutes : undefined,
                payerId: editPayer,
              }),
            ).then((ok) => {
              if (!ok) return;
              setSheet(null);
              toast.success('Perubahan kesimpan.');
            })
          }
        >
          Simpan perubahan
        </Button>
      </DetailSheet>

      {bill.photoUrl && <PhotoViewer url={bill.photoUrl} open={photoOpen} onClose={() => setPhotoOpen(false)} />}

      <MorphingModal
        viewId={askOpen ? 'confirm' : null}
        placement="center"
        onClose={() => setAskOpen(false)}
        ariaLabel={ask?.title}
        labels={{ close: 'Tutup' }}
      >
        <div className="text-center">
          <h2 className="text-lg font-semibold leading-6">{ask?.title}</h2>
          {ask?.body && <p className="mt-1.5 text-sm text-muted-foreground">{ask.body}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="lg" onClick={() => setAskOpen(false)}>
              Batal
            </Button>
            <Button
              size="lg"
              className="bg-danger px-3 text-white hover:bg-danger/90"
              onClick={() => {
                setAskOpen(false);
                ask?.run();
              }}
            >
              {ask?.label}
            </Button>
          </div>
        </div>
      </MorphingModal>
    </div>
  );
}
