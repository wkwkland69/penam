import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronDown, History, ListChecks, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  BillDetail as BillDetailType,
  BillItemDetail,
  ItemCategory,
  ItemInput,
  SplitMode,
} from '../../shared/types';
import { useApp } from '../App';
import { cleanPortions, resolveSharedUsers, stepMinutes } from '../../shared/split';
import Avatar from '../components/Avatar';
import DateField from '../components/DateField';
import PageHeader from '../components/PageHeader';
import { celebrate } from '../festive/celebrate';
import PortionPicker from '../components/PortionPicker';
import MyShareCard from '../components/MyShareCard';
import ShareLink from '../components/ShareLink';
import PayoutCard from '../components/PayoutCard';
import StatusStamp from '../components/StatusStamp';
import ActivityList from '../components/ActivityList';
import LocationMap from '../components/LocationMap';
import SegmentTabs from '../components/SegmentTabs';
import { ApiError, api } from '../lib/api';
import { haptic } from '../lib/haptics';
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
  onDelete: () => void;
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

  return (
    <div className="py-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.85rem] font-semibold">{item.name}</p>
          <p className="mt-0.5 truncate text-[0.7rem] text-soft">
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
          </p>
        </div>
        <span className="num text-[0.85rem] font-semibold">{rupiah(item.total)}</span>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex h-7 w-7 shrink-0 items-center justify-center text-soft"
          aria-label="Ubah item"
        >
          <Pencil size={14} />
        </button>
      </div>

      {open && (
        <div className="mt-2.5 space-y-2 border-t border-line pt-2.5">
          <input
            className="field text-sm"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nama item"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              className="field text-xs"
              value={category}
              onChange={(event) => setCategory(event.target.value as ItemCategory)}
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {categoryLabel(option)}
                </option>
              ))}
            </select>
            <input
              className="field num text-right text-sm"
              type="number"
              inputMode="numeric"
              min={0}
              value={total}
              onChange={(event) => setTotal(Number(event.target.value) || 0)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(category === 'table' || category === 'package'
              ? MODES
              : MODES.filter((entry) => entry.key !== 'table_minutes')
            ).map((entry) => (
              <button
                key={entry.key}
                type="button"
                className="chip"
                data-active={mode === entry.key}
                onClick={() => setMode(entry.key)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {mode === 'assigned' && (
            <select
              className="field text-xs"
              value={assigned}
              onChange={(event) => setAssigned(event.target.value)}
            >
              <option value="">Pilih orang</option>
              {bill.participants.map((participant) => (
                <option key={participant.id} value={participant.user.id}>
                  {participant.user.name}
                </option>
              ))}
            </select>
          )}
          {mode === 'shared' && (
            <div className="rounded-lg bg-paper px-2.5 py-2">
              <p className="text-[0.7rem] text-soft">
                {sharedSelected.length === 0
                  ? 'Belum milih siapa-siapa — nanti dibagi rata semua.'
                  : `Dibagi ke ${sharedSelected.length} dari ${bill.participants.length} peserta`}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {bill.participants.map((participant) => (
                  <button
                    key={participant.id}
                    type="button"
                    className="chip"
                    data-active={sharedSelected.includes(participant.user.id)}
                    onClick={() => toggleShared(participant.user.id)}
                  >
                    {participant.user.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!['tax', 'service', 'discount'].includes(category) && (
            <button
              type="button"
              className="chip"
              data-active={noTax}
              onClick={() => setNoTax((value) => !value)}
            >
              Tanpa pajak & service
            </button>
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
          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              className="btn btn-primary flex-1 py-2 text-xs"
              onClick={save}
              disabled={busy || (mode === 'portions' && Object.keys(portionsClean).length === 0)}
            >
              <Check size={14} /> Simpan
            </button>
            <button
              type="button"
              className="btn btn-danger px-3 py-2 text-xs"
              onClick={onDelete}
              disabled={busy}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}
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
  const [tab, setTab] = useState<'items' | 'log'>('items');
  const [paneDir, setPaneDir] = useState<1 | -1>(1);
  const [swipeStart, setSwipeStart] = useState<{ x: number; y: number } | null>(null);

  function changeTab(next: 'items' | 'log') {
    if (next === tab) return;
    setPaneDir(next === 'log' ? 1 : -1);
    setTab(next);
  }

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
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-soft">
          <Loader2 size={16} className="animate-spin" /> Ambil data…
        </p>
      </div>
    );
  }

  if (state === 'missing' || !bill) {
    return (
      <div>
        <PageHeader title="Tagihan" />
        <div className="mx-4 py-10 text-center">
          <p className="text-sm font-semibold">Tagihan ga ketemu.</p>
          <p className="mt-1 text-xs text-soft">Mungkin udah dihapus.</p>
          <button className="btn btn-ghost mt-4 w-full" onClick={() => navigate('/')}>
            Balik ke beranda
          </button>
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

  async function addPerson() {
    const name = personName.trim();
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
    if (ok) setPersonName('');
  }

  return (
    <div className="pb-24">
      <PageHeader
        title={bill.title}
        subtitle={`${bill.venue ? `${bill.venue} · ` : ''}${dateLabel(bill.billDate)} · ${typeLabel(bill.type)}`}
      />

      {error && <p className="mx-4 mb-2 text-xs text-danger">{error}</p>}

      <MyShareCard
        bill={bill}
        me={me ?? null}
        payout={payerPayout}
        busy={busy}
        onSetPaid={async (paid) => {
          if (!me) return false;
          const ok = await run(() => api.markPaid(bill.id, me.id, paid));
          // Konfeti nunggu animasi proses di slider kelar.
          if (ok && paid) window.setTimeout(() => celebrate(), 1300);
          return ok;
        }}
      />

      <ShareLink key={bill.id} billId={bill.id} title={bill.title} />

      <section className="sheet mx-4 px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.7rem] text-soft">Total tagihan</p>
            <p className="num mt-0.5 text-2xl font-black leading-none">{rupiah(bill.total)}</p>
          </div>
          <StatusStamp status={bill.status} mine={viewer.status} />
        </div>

        <dl className="mt-3 space-y-1 border-t border-line pt-2.5 text-[0.8rem]">
          <div className="flex justify-between">
            <dt className="text-soft">Subtotal</dt>
            <dd className="num">{rupiah(bill.subtotal)}</dd>
          </div>
          {bill.tax > 0 && (
            <div className="flex justify-between">
              <dt className="text-soft">Pajak</dt>
              <dd className="num">{rupiah(bill.tax)}</dd>
            </div>
          )}
          {bill.service > 0 && (
            <div className="flex justify-between">
              <dt className="text-soft">Service</dt>
              <dd className="num">{rupiah(bill.service)}</dd>
            </div>
          )}
          {bill.discount > 0 && (
            <div className="flex justify-between">
              <dt className="text-soft">Diskon</dt>
              <dd className="num text-ok">− {rupiah(bill.discount)}</dd>
            </div>
          )}
        </dl>

        <div className="mt-2.5 flex items-center gap-2 border-t border-line pt-2.5">
          <Avatar name={bill.payer.name} size={24} tone="soft" />
          <p className="text-[0.75rem] text-soft">
            <span className="font-semibold text-ink">{bill.payer.name}</span> yang nalangin
          </p>
          {bill.tableMinutes > 0 && (
            <span className="ml-auto text-[0.72rem] text-soft">
              meja {minutesLabel(bill.tableMinutes)}
            </span>
          )}
        </div>

        {/* Yang masih harus transfer udah dapet rekeningnya di kartu "Bagian lo". */}
        {!(me && !me.isPayer && !me.paidAt) && (
          <PayoutCard payerName={bill.payer.name} payout={payerPayout} isMe={viewer.isPayer} />
        )}

        {bill.notes && <p className="mt-2 text-[0.75rem] text-soft">“{bill.notes}”</p>}

        {bill.photoUrl && (
          <a href={bill.photoUrl} target="_blank" rel="noreferrer" className="mt-3 block">
            <img
              src={bill.photoUrl}
              alt="Foto struk"
              className="max-h-52 w-full rounded-lg object-cover"
            />
            <span className="mt-1 block text-center text-[0.65rem] text-soft">
              tap buat gedein
            </span>
          </a>
        )}
      </section>

      {bill.location && (
        <section className="mx-4 mt-3">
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
        </section>
      )}

      {bill.warnings.length > 0 && (
        <div className="mx-4 mt-2 space-y-1 rounded-lg bg-accent-soft px-3 py-2">
          {bill.warnings.map((warning) => (
            <p key={warning} className="text-[0.72rem] leading-snug">
              {warning}
            </p>
          ))}
        </div>
      )}

      {viewer.isPayer && (
        <section className="sheet mx-4 mt-2 px-4 py-3.5">
          <>
            <div className="flex items-baseline justify-between">
              <h2 className="text-[0.95rem] font-bold">Lo yang nalangin</h2>
              <span className="num text-[0.72rem] text-soft">
                {unpaidParticipants.length} belum setor
              </span>
            </div>
            <p className="mt-1 text-[0.75rem] text-soft">
              {unpaidParticipants.length === 0
                ? 'Semua udah setor.'
                : `Total ${rupiah(owedTotal)} masih di mereka.`}
            </p>
            {unpaidParticipants.length > 0 && (
              <ul className="mt-1 divide-y divide-line">
                {unpaidParticipants.map((participant) => (
                  <li key={participant.id} className="flex items-center justify-between py-2">
                    <span className="text-[0.85rem]">{participant.user.name}</span>
                    <span className="num text-[0.85rem] font-semibold">
                      {rupiah(participant.share.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        </section>
      )}

      <div className="mx-4 mt-4 mb-2">
        <SegmentTabs
          items={[
            {
              key: 'items',
              label: 'Item',
              icon: <ListChecks size={18} strokeWidth={2.2} />,
              badge: bill.items.length,
            },
            { key: 'log', label: 'Log perubahan', icon: <History size={18} strokeWidth={2.2} /> },
          ]}
          value={tab}
          onChange={changeTab}
        />
      </div>

      {/* Geser kiri/kanan di isi tab juga pindah tab. */}
      <div
        className="overflow-x-clip"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (touch) setSwipeStart({ x: touch.clientX, y: touch.clientY });
        }}
        onTouchEnd={(event) => {
          const touch = event.changedTouches[0];
          const start = swipeStart;
          setSwipeStart(null);
          if (!touch || !start) return;
          const target = event.target as HTMLElement;
          if (target.closest('input, select, textarea, [data-no-swipe]')) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
          const next = dx < 0 ? 'log' : 'items';
          if (next !== tab) {
            haptic('tick');
            changeTab(next);
          }
        }}
      >
        {tab === 'items' ? (
          <section
            key="items"
            role="tabpanel"
            className={`sheet mx-4 px-4 py-3.5 ${paneDir > 0 ? 'pane-in-right' : 'pane-in-left'}`}
          >
        <div className="divide-y divide-line">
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
              onDelete={() => {
                if (confirm(`Hapus item "${item.name}"?`)) {
                  void run(() => api.deleteItem(item.id));
                }
              }}
            />
          ))}
        </div>

        <div className="mt-2.5 space-y-2 border-t border-line pt-2.5">
          <div className="flex gap-2">
            <input
              className="field flex-1 text-sm"
              value={newItem.name}
              onChange={(event) => setNewItem({ ...newItem, name: event.target.value })}
              placeholder="Nama item"
            />
            <input
              className="field num w-24 text-right text-sm"
              type="number"
              inputMode="numeric"
              min={0}
              value={newItem.total || ''}
              onChange={(event) =>
                setNewItem({ ...newItem, total: Number(event.target.value) || 0 })
              }
              placeholder="0"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              className="field text-xs"
              value={newItem.category}
              onChange={(event) =>
                setNewItem({ ...newItem, category: event.target.value as ItemCategory })
              }
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {categoryLabel(category)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-ghost shrink-0 px-3 py-2 text-xs"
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
              }}
            >
              <Plus size={14} /> Tambah
            </button>
          </div>
        </div>
      </section>
        ) : (
          <section
            key="log"
            role="tabpanel"
            className={`sheet mx-4 px-4 py-3.5 ${paneDir > 0 ? 'pane-in-right' : 'pane-in-left'}`}
          >
            <ActivityList entries={bill.activity} />
          </section>
        )}
      </div>

      <section className="sheet mx-4 mt-2 px-4 py-3.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[0.95rem] font-bold">Peserta</h2>
          <span className="num text-[0.72rem] text-soft">
            {bill.paidCount}/{bill.participantCount} setor
          </span>
        </div>

        <ul className="mt-1 divide-y divide-line">
          {sortedParticipants.map((participant) => (
            <li
              key={participant.id}
              className={`py-2.5 ${
                participant.user.id === boot.me.id ? '-mx-2 rounded-lg border-b-0! bg-accent-soft px-2' : ''
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={participant.user.name}
                  size={28}
                  tone={
                    participant.user.id === boot.me.id
                      ? 'ink'
                      : participant.isPayer
                        ? 'accent'
                        : 'soft'
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.85rem] font-semibold">
                    {participant.user.name}
                    {participant.user.id === boot.me.id && (
                      <span className="ml-1 text-[0.7rem] font-normal text-soft">· lo</span>
                    )}
                  </p>
                  <p className="truncate text-[0.7rem] text-soft">
                    {bill.type === 'billiard'
                      ? `${minutesLabel(participant.playMinutes)} · porsi ${percent(participant.share.ratio)}`
                      : participant.isPayer
                        ? 'yang nalangin'
                        : 'bagi rata'}
                    {participant.paidAt && participant.paidBy && participant.paidBy.id !== participant.user.id
                      ? ` · ditandain ${participant.paidBy.name}`
                      : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="num text-[0.85rem] font-bold">{rupiah(participant.share.total)}</p>
                  <p
                    className={`text-[0.68rem] font-semibold ${
                      participant.isPayer
                        ? 'text-ink'
                        : participant.paidAt
                          ? 'text-ok'
                          : 'text-danger'
                    }`}
                  >
                    {participant.isPayer ? 'nalangin' : participant.paidAt ? 'lunas' : 'belum'}
                  </p>
                </div>
              </div>
              <div className="mt-1 flex items-center justify-end gap-2.5 text-[0.7rem]">
                {bill.type === 'billiard' && (
                  <button
                    type="button"
                    className="font-semibold text-soft"
                    disabled={busy}
                    onClick={() => {
                      setEditMinutesId(participant.id);
                      setEditMinutesValue(participant.playMinutes);
                    }}
                  >
                    ubah jam
                  </button>
                )}
                {participant.isPayer ? null : (
                  <button
                    type="button"
                    className={`font-semibold ${participant.paidAt ? 'text-soft' : 'text-ok'}`}
                    disabled={busy}
                    onClick={() => {
                      const paying = !participant.paidAt;
                      void run(() => api.markPaid(bill.id, participant.id, paying)).then((ok) => {
                        if (ok && paying) celebrate(`${participant.user.name} lunas. Santa nyatet.`);
                      });
                    }}
                  >
                    {participant.paidAt ? 'batalin lunas' : 'tandain lunas'}
                  </button>
                )}
                {!participant.isPayer && (
                  <button
                    type="button"
                    className="font-semibold text-danger"
                    disabled={busy}
                    onClick={() => {
                      if (confirm(`Keluarin ${participant.user.name} dari peserta?`)) {
                        void run(() => api.removeParticipant(participant.id));
                      }
                    }}
                  >
                    keluarin
                  </button>
                )}
              </div>
              {editMinutesId === participant.id && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="num mr-1 text-[0.78rem] font-semibold">
                    {minutesLabel(editMinutesValue)}
                  </span>
                  <button
                    type="button"
                    className="chip"
                    disabled={editMinutesValue <= 30}
                    onClick={() => setEditMinutesValue((value) => stepMinutes(value, -30, 30))}
                  >
                    −30m
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setEditMinutesValue((value) => stepMinutes(value, 30))}
                  >
                    +30m
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setEditMinutesValue((value) => stepMinutes(value, 60))}
                  >
                    +1j
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary px-3 py-1.5 text-[0.7rem]"
                    disabled={busy}
                    onClick={() => {
                      setEditMinutesId(null);
                      void run(() => api.updateParticipant(participant.id, editMinutesValue));
                    }}
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    className="text-[0.7rem] text-soft"
                    onClick={() => setEditMinutesId(null)}
                  >
                    batal
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-2.5 flex gap-2 border-t border-line pt-2.5">
          <input
            className="field text-xs"
            value={personName}
            list="bill-candidates"
            onChange={(event) => setPersonName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void addPerson();
              }
            }}
            placeholder="Tambah orang…"
          />
          <datalist id="bill-candidates">
            {candidates.map((user) => (
              <option key={user.id} value={user.name} />
            ))}
          </datalist>
          <button
            type="button"
            className="btn btn-ghost shrink-0 px-3 py-2 text-xs"
            disabled={busy || !personName.trim()}
            onClick={() => void addPerson()}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          </button>
        </div>
        <p className="mt-1.5 text-[0.68rem] text-soft">
          {bill.type === 'billiard'
            ? 'Pilih dari member atau ketik nama baru. Jam main diatur lewat “ubah jam”.'
            : 'Pilih dari member atau ketik nama baru. Ikut bagi rata.'}
        </p>
      </section>

      <details className="sheet mx-4 mt-2 px-4 py-3.5">
        <summary className="flex cursor-pointer items-center justify-between text-[0.95rem] font-bold">
          Edit tagihan
          <ChevronDown size={16} className="text-soft" />
        </summary>
        <div className="mt-3 space-y-2">
          <input
            className="field text-sm"
            value={editTitle}
            onChange={(event) => setEditTitle(event.target.value)}
            placeholder="Judul"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              className="field text-sm"
              value={editVenue}
              onChange={(event) => setEditVenue(event.target.value)}
              placeholder="Tempat"
            />
            <DateField dense value={editDate} onChange={setEditDate} />
          </div>
          <div className={bill.type === 'billiard' ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
            {bill.type === 'billiard' && (
              <div>
                <span className="mb-1 flex items-baseline justify-between gap-2 text-[0.7rem] text-soft">
                  Durasi meja
                  <span className="num font-semibold text-ink">{minutesLabel(editMinutes)}</span>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="chip"
                    disabled={editMinutes <= 0}
                    onClick={() => setEditMinutes((value) => stepMinutes(value, -30))}
                  >
                    −30m
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setEditMinutes((value) => stepMinutes(value, 30))}
                  >
                    +30m
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setEditMinutes((value) => stepMinutes(value, 60))}
                  >
                    +1j
                  </button>
                </div>
              </div>
            )}
            <label className="block">
              <span className="label">Yang nalangin</span>
              <select
                className="field text-sm"
                value={editPayer}
                onChange={(event) => setEditPayer(event.target.value)}
              >
                {boot.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="button"
            className="btn btn-primary w-full py-2 text-xs"
            disabled={busy}
            onClick={() =>
              run(() =>
                api.updateBill(bill.id, {
                  title: editTitle,
                  venue: editVenue || null,
                  billDate: editDate,
                  tableMinutes: bill.type === 'billiard' ? editMinutes : undefined,
                  payerId: editPayer,
                }),
              )
            }
          >
            <Check size={14} /> Simpan perubahan
          </button>
          <button
            type="button"
            className="btn btn-danger w-full py-2 text-xs"
            disabled={busy}
            onClick={() => {
              if (!confirm('Hapus tagihan ini? Log-nya tetap kesimpan.')) return;
              void api
                .deleteBill(bill.id)
                .then(async () => {
                  await refresh().catch(() => undefined);
                  navigate('/', { replace: true });
                })
                .catch((err) =>
                  setError(err instanceof ApiError ? err.message : 'Gagal hapus tagihan.'),
                );
            }}
          >
            <Trash2 size={14} /> Hapus tagihan
          </button>
        </div>
      </details>

      <p className="mt-3 px-4 text-center text-[0.68rem] text-soft">
        dibikin {relativeLabel(bill.createdAt)} · tiap perubahan masuk log
      </p>
    </div>
  );
}
