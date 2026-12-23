import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Camera,
  ChevronRight,
  LocateFixed,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  BillLocation,
  CreateBillPayload,
  ItemCategory,
  ScanData,
  SplitMode,
} from '../../shared/types';
import { useApp } from '../App';
import { celebrate } from '../festive/celebrate';
import { useFestive } from '../festive/season';
import PageHeader from '../components/PageHeader';
import ReceiptCamera from '../components/ReceiptCamera';
import Avatar from '../components/Avatar';
import PortionPicker from '../components/PortionPicker';
import DateField from '../components/DateField';
import { cleanPortions, deriveBillType, resolveSharedUsers, stepMinutes } from '../../shared/split';
import { ApiError, api, waitForScanJob } from '../lib/api';
import { fileToJpegDataUrl } from '../lib/image';
import { readJpegGps } from '../lib/exif';
import { clearPendingScan, loadPendingScan, savePendingScan } from '../lib/pendingScan';
import LocationMap, { preloadMap } from '../components/LocationMap';
import {
  AdaptiveStepper,
  AdaptiveStepperDecrement,
  AdaptiveStepperIncrement,
  AdaptiveStepperValue,
} from '@/components/motion/adaptive-stepper';
import { BottomSheet } from '@/components/motion/bottom-sheet';
import { Button } from '@/components/motion/button';
import { Checkbox } from '@/components/motion/checkbox';
import { Input } from '@/components/motion/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/motion/select';
import { Switch } from '@/components/motion/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { cn } from '@/lib/utils';

type DraftLocation = BillLocation & { approximate?: boolean };

/** Animasi autofill: per item maks ~0,8 detik. */
const ITEM_SCROLL_MS = 250;
const ITEM_FILL_MS = 500;
/** Peta terbang ke lokasi dulu (1,3 detik), baru item diisi. */
const MAP_FLY_MS = 1300;
/** Batas nunggu peta selesai dimuat (download style/tile); lewat ini item tetap jalan. */
const MAP_LOAD_WAIT_MS = 6000;
/** Setelah peta siap: nunggu terbang + jatuhin pin, plus cadangan. */
const MAP_FLY_WAIT_MS = MAP_FLY_MS + 700;
/** Batas nunggu cari lokasi dari alamat struk. */
const GEOCODE_WAIT_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([promise, new Promise<undefined>((resolve) => setTimeout(resolve, ms))]);
}

const LOCATION_CAPTION: Record<BillLocation['source'], string> = {
  photo: 'Dari GPS foto struk',
  receipt: 'Dari alamat di struk',
  device: 'Dari lokasi HP',
  manual: 'Diisi manual',
};
import { categoryLabel, dateLabel, minutesLabel, rupiah, todayIso } from '../lib/format';

let seq = 0;
function nextKey(): string {
  seq += 1;
  return `row-${seq}`;
}

interface DraftItem {
  key: string;
  name: string;
  category: ItemCategory;
  total: number;
  splitMode: SplitMode;
  assignedUserId: string | null;
  sharedUserIds: string[] | null;
  portions: Record<string, number>;
  noTax: boolean;
}

interface ScanAsk {
  blKeys: string[];
  drinkKeys: string[];
}

const TABLE_NAME = /(meja|table|biliar|bilyar|billiard|jam main)/i;
const DRINK_NAME =
  /(beer|bir\b|bintang|pint|bottle|botol|vodka|whisky|whiskey|soju|sake|wine|tuak|arak|minum|drink|cocktail|mocktail|soda|cola|coke|sprite|fanta|teh|kopi|coffee|juice|jus|susu|milk|air|water|lemon|tea|latte|matcha|lager|stout)/i;

function looksLikeTable(name: string): boolean {
  return TABLE_NAME.test(name);
}

function looksLikeDrink(name: string): boolean {
  return DRINK_NAME.test(name);
}

function guessItemCategory(name: string): ItemCategory {
  return looksLikeDrink(name) ? 'drink' : 'food';
}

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

const MODES: SplitMode[] = ['table_minutes', 'equal', 'assigned', 'shared', 'portions'];

const MODE_LABEL: Record<SplitMode, string> = {
  table_minutes: 'Jam main',
  equal: 'Rata',
  assigned: 'Solo',
  shared: 'Sharing',
  portions: 'Per porsi',
};

const JARVIS_LINES = [
  'jarvis lagi ngehapus noda kopi di struk lu.',
  'jarvis baca angka 8 sama 6 kayak baca sandi perang.',
  'jangan berisik, jarvis lagi ngitung es teh satu-satu.',
  'jarvis lagi minjem angka ke kalkulator sebelah.',
  'struk lu keriput kayak muka abis kalah billiard. jarvis setrika dulu.',
  'jarvis curiga kasirnya nulis harga pake spidol gemuk.',
  'jarvis ngitung pake jari. jarinya sepuluh, angkanya sebelas.',
  'jarvis nemu item "lain-lain" dan sekarang lagi mikir keras.',
  'jarvis baca indomie jadi indomie goreng spesial. semoga bener.',
  'jarvis ngecek pajak 10% itu beneran pajak atau iseng.',
  'ada angka 6.000 nyempil di pojok. jarvis lagi mikir itu apaan.',
  'jarvis debat sama diri sendiri soal pembulatan seratus perak.',
  'jarvis baca jam main lu, bukan jam pulang. tenang.',
  'jarvis nebak mana harga meja, mana harga stik yang ilang.',
  'tinta struk lu pudar. jarvis merem dulu biar fokus.',
  'jarvis ngitung bola billiard dulu, duitnya belakangan.',
  'jarvis mau minta struk difoto ulang, tapi gengsi.',
  'jarvis nyocokin total struk sama total di kepala lu.',
  'jarvis ngeliat service 5% dan langsung ngerasa dilayani.',
  'jarvis lagi nyusun ulang urutan minuman biar rapi.',
  'ada tulisan kasir yang mirip cakar ayam. jarvis lagi nerjemahin.',
  'jarvis ngitung meja per jam, bukan per detik. santai.',
  'jarvis curiga ada harga yang ditulis pake pensil.',
  'jarvis ngecek total dua kali. bukan ragu, cuma perfeksionis.',
  'jarvis lagi ngelus struk yang lecek biar angkanya kebaca.',
  'jarvis nemu diskon dan langsung curiga ada jebakan.',
  'jarvis ngeliat 250.700 dan pengen bilang wih.',
  'jarvis lagi ngitung rokok yang ditulis tanpa harga.',
  'jarvis baca "teh x3" dan langsung ngitung tiga gelas.',
  'jarvis lagi nyari titik desimal yang ilang.',
  'jarvis ngeliat tulisan "cash" dan mikir siapa yang bayar.',
  'jarvis ngitung paket meja, bukan paket internet.',
  'jarvis lagi ngira-ngira tip kasir ada apa enggak.',
  'jarvis mindahin koma tanpa ngerusak angka. susah banget.',
  'jarvis ngecek apakah 21.800 itu pajak atau nomor darurat.',
  'jarvis baca harga per jam, bukan per menit. bener kan?',
  'jarvis lagi ngitung uang receh buat pembulatan.',
  'jarvis nemu angka 120.000 dan langsung curiga meja vip.',
  'jarvis nyatet minuman yang lupa ditulis kasir, katanya.',
  'jarvis ngecek apakah servisnya termasuk senyum.',
  'jarvis ngurutin item dari yang paling mahal biar dramatis.',
  'jarvis lagi baca struk sambil nahan ketawa.',
  'jarvis ngeliat total dan ngangguk-ngangguk.',
  'jarvis ngecek tanggal struk biar nggak salah bulan.',
  'jarvis nemu dua harga yang sama dan lagi milih yang mana.',
  'jarvis ngitung stick keju per batang. niat banget.',
  'jarvis ngecek apakah pajaknya dihitung dari subtotal.',
  'jarvis ngeliat angka 18.000 dan inget harga gorengan.',
  'jarvis ngerapiin urutan minuman, makanan, pajak.',
  'jarvis baca "2 jam" dan langsung ngitung per menit.',
  'jarvis ngecek total di tengah struk sama total di bawah.',
  'jarvis ngeliat coretan di pinggir struk. katanya itu angka.',
  'jarvis ngitung porsi masing-masing orang. bukan urusan dia sih.',
  'jarvis nemu item tanpa nama dan langsung ngarang nama.',
  'jarvis ngecek harga teh manis sama teh tawar.',
  'jarvis nyamain total minuman biar nggak ada yang protes.',
  'jarvis lagi ngitung, bukan scrolling sosmed.',
  'jarvis baca "QRIS" dan langsung nanya siapa yang nalangin.',
  'jarvis ngelus layar, bukan struknya. tetep aja.',
  'jarvis nemu angka dobel dan mikir itu item apa.',
  'jarvis ngitung mie instan, bukan bintang di langit.',
  'jarvis ngecek durasi meja, kayaknya lebih dari dua jam.',
  'jarvis nemu tulisan "grand total" dan langsung grand banget.',
  'jarvis ngitung pajak pake rumus, bukan feeling.',
  'jarvis ngeliat 10% dan langsung inget pelajaran sekolah.',
  'jarvis ngecek ada biaya kebersihan nyelip apa nggak.',
  'jarvis baca angka 44.000 dan mikir itu dua orang atau satu.',
  'jarvis ngitung sambil baca doa biar akurat.',
  'jarvis nemu harga minuman lebih murah di struk lama. iri.',
  'jarvis ngerapiin tabel di kepalanya dulu.',
  'jarvis ngeliat tanggal dan mikir ini hari apa.',
  'jarvis ngecek nama tempatnya biar nggak salah tulis.',
  'jarvis nemu tulisan tangan yang miring. dia miringin kepala.',
  'jarvis ngitung total, bukan totalan drama circle.',
  'jarvis nemu harga 36.000 dan nginget tiga gelas teh.',
  'jarvis ngecek kalau ada item yang harusnya bonus.',
  'jarvis ngeliat 5% dan mikir itu diskon atau service.',
  'jarvis ngitung per jam biar adil buat yang baru dateng.',
  'jarvis nemu struk dua bahasa. dia pilih bahasa angka.',
  'jarvis ngitung sambil nahan bersin. jangan diganggu.',
  'jarvis ngeliat meja 4 dan mikir siapa yang main di meja 3.',
  'jarvis ngecek kalau pajaknya dobel. katanya belum.',
  'jarvis nemu total yang bulat banget dan agak curiga.',
  'jarvis ngitung stik billiard yang patah. ada biayanya?',
  'jarvis ngeliat "cash" dan mikir siapa yang pegang dompet.',
  'jarvis ngerapiin nominal biar nggak ada yang nanya.',
  'jarvis nemu item tersembunyi di lipatan struk.',
  'jarvis ngitung minuman yang dipesan bareng.',
  'jarvis ngeliat harga meja dan langsung ngitung per menit.',
  'jarvis ngecek apakah tax dine-in atau takeaway.',
  'jarvis nemu angka 700 di belakang dan pengen dibuletin.',
  'jarvis ngitung sambil nyocokin sama struk lama.',
  'jarvis ngeliat 218.000 dan inget tanggal 218. bukan.',
  'jarvis ngecek nama kasir, siapa tau itu temen.',
  'jarvis nemu menu tanpa harga. dia ngarang harga.',
  'jarvis ngitung nominal sambil ngitung napas.',
  'jarvis ngeliat total dan langsung ngecek ulang pajaknya.',
  'jarvis nemu minuman tiga gelas dan mikir ada yang nggak bayar.',
  'jarvis ngecek durasi main, katanya dua jam kurang.',
  'jarvis ngeliat 21.800 dan inget nomor rumah. bukan.',
  'jarvis ngitung sambil mastiin nggak ada item hantu.',
  'jarvis nemu struk licin karena minyak. dia hati-hati.',
  'jarvis ngecek mana subtotal, mana total akhir.',
  'jarvis ngeliat angka miring dan langsung ngebut.',
  'jarvis ngitung sambil ngecek kalau ada yang udah bayar.',
  'jarvis nemu harga gorengan dan langsung lapar.',
  'jarvis ngecek paket meja yang mungkin udah termasuk minum.',
  'jarvis ngeliat total dan mikir uang recehnya ke mana.',
  'jarvis ngecek kalau ada biaya admin di struk.',
  'jarvis nemu tulisan "lunas" dan langsung tenang.',
  'jarvis ngitung ulang karena yang pertama kurang yakin.',
  'jarvis ngeliat dua angka mirip dan milih yang masuk akal.',
  'jarvis ngecek kalau ada pajak restoran dobel.',
  'jarvis nemu harga minuman tanpa jumlah. dia asumsi satu.',
  'jarvis ngitung sambil ngecek jam di sisi struk.',
  'jarvis nemu baris kosong dan mikir itu item apa.',
  'jarvis ngitung sambil ngecek total yang di bold.',
  'jarvis ngeliat angka kecil di pojok dan lagi zoom.',
];

const FESTIVE_JARVIS = [
  'jarvis pake topi santa biar bacanya lebih teliti.',
  'rudolph bantu nyenterin struknya pake hidung.',
  'jarvis ngecek ini struk natal atau struk biasa.',
  'jarvis nyari item "kue jahe" tapi adanya es teh.',
  'jarvis ngitung sisa hari ke tahun baru sambil ngitung pajak.',
  'jarvis lagi bungkus angka-angkanya pake pita.',
  'santa nanya, ini masuk daftar baik atau daftar nalangin?',
];

function randomJarvisIndex(prev = -1) {
  let next = Math.floor(Math.random() * JARVIS_LINES.length);
  if (next === prev) next = (next + 1) % JARVIS_LINES.length;
  return next;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** Ketik teks dengan durasi tetap (maks `maxDuration` ms), berapapun panjangnya. */
async function typeText(
  text: string,
  apply: (value: string) => void,
  alive: () => boolean,
  maxDuration = 500,
) {
  if (!text) {
    apply('');
    return;
  }
  const duration = Math.min(maxDuration, text.length * 28);
  const start = performance.now();
  let shown = 0;
  while (shown < text.length) {
    await sleep(16);
    if (!alive()) return;
    const t = Math.min(1, (performance.now() - start) / duration);
    const next = t >= 1 ? text.length : Math.ceil(text.length * t);
    if (next !== shown) {
      shown = next;
      apply(text.slice(0, shown));
    }
  }
}
/** Angka naik dari 0 ke target dalam `duration` ms (ease-out). */
async function countUp(
  target: number,
  apply: (value: number) => void,
  alive: () => boolean,
  duration = 500,
) {
  if (target <= 0) {
    apply(target);
    return;
  }
  const start = performance.now();
  for (;;) {
    await sleep(16);
    if (!alive()) return;
    const t = Math.min(1, (performance.now() - start) / duration);
    if (t >= 1) break;
    const eased = 1 - (1 - t) ** 3;
    apply(Math.min(target, Math.round((target * eased) / 100) * 100));
  }
  apply(target);
}
function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

async function slowScrollTo(el: HTMLElement | null, alive: () => boolean, duration = 650) {
  if (!el) return;
  const from = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const rect = el.getBoundingClientRect();
  const to = Math.max(0, Math.min(max, from + rect.top - (window.innerHeight - rect.height) / 2));
  const delta = to - from;
  if (Math.abs(delta) < 2) return;
  const start = performance.now();
  for (;;) {
    await sleep(16);
    if (!alive()) return;
    const t = Math.min(1, (performance.now() - start) / duration);
    window.scrollTo(0, from + delta * easeInOut(t));
    if (t >= 1) return;
  }
}

function newItem(overrides: Partial<DraftItem> = {}): DraftItem {
  return {
    key: nextKey(),
    name: '',
    category: 'drink',
    total: 0,
    splitMode: 'equal',
    assignedUserId: null,
    sharedUserIds: null,
    portions: {},
    noTax: false,
    ...overrides,
  };
}

/** Langkah tampilan: 1 foto/scan, 2 peserta, 3 item, 4 cek. */
type Step = 1 | 2 | 3 | 4;
type Sheet =
  | { kind: 'item'; key: string }
  | { kind: 'info'; focus: 'title' | 'venue' | 'date' | 'notes' }
  | { kind: 'location' };

const STEP_TITLE: Record<Step, string> = { 1: 'Catat tagihan', 2: 'Peserta', 3: 'Item', 4: 'Cek' };

/** Garis progres per langkah: yang udah dan yang lagi dibuka keisi. `tone` buat latar gelap kamera. */
function StepProgress({ step, tone = 'page' }: { step: Step; tone?: 'page' | 'camera' }) {
  return (
    <div
      role="progressbar"
      aria-label={`Langkah ${step} dari 4`}
      aria-valuemin={1}
      aria-valuemax={4}
      aria-valuenow={step}
      className="mb-2 mt-3 flex gap-1.5"
    >
      {[1, 2, 3, 4].map((n) => (
        <span
          key={n}
          className={cn(
            'h-1 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none',
            n <= step
              ? tone === 'camera' ? 'bg-white' : 'bg-foreground'
              : tone === 'camera' ? 'bg-white/25' : 'bg-border-strong',
          )}
        />
      ))}
    </div>
  );
}
const SHEET_LABELS = { close: 'Tutup' };
const FIELD = { field: 'border-border-strong' };

function Group({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('divide-y divide-border rounded-2xl border border-border', className)}>{children}</div>;
}

/** Baris "label · nilai >" yang kebuka jadi sheet. */
function NavRow({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      pressScale={1}
      onClick={onClick}
      className="h-auto min-h-14 w-full justify-between gap-3 rounded-none px-4 py-2 text-base font-normal text-foreground first:rounded-t-2xl last:rounded-b-2xl"
    >
      <span className="shrink-0">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <span className="truncate">{value}</span>
        <ChevronRight size={18} strokeWidth={1.8} className="shrink-0" aria-hidden />
      </span>
    </Button>
  );
}

function MoneyRow({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4">
      <span>{label}</span>
      <span className={cn('num text-muted-foreground', className)}>{value}</span>
    </div>
  );
}

/** Pil pilihan (menyala = kepilih). */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant={on ? 'primary' : 'outline'} aria-pressed={on} className="max-w-full px-4" onClick={onClick}>
      <span className="truncate">{children}</span>
    </Button>
  );
}

/** Baris bercentang: seluruh baris bisa ditekan, fokus keyboard cukup di centangnya. */
function CheckRow({
  label,
  checked,
  onToggle,
  children,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center pr-1.5">
      <Button
        variant="ghost"
        pressScale={1}
        tabIndex={-1}
        aria-hidden
        onClick={onToggle}
        className="h-auto min-h-14 min-w-0 flex-1 justify-start gap-3 rounded-none bg-transparent px-4 text-left font-normal text-foreground hover:bg-transparent"
      >
        {children}
      </Button>
      <Checkbox checked={checked} onCheckedChange={onToggle} aria-label={label} className="h-11 w-11 justify-center" />
    </div>
  );
}

export default function NewBill() {
  const { boot, refresh } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const manualMode = params.get('manual') === '1';
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const minutesRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLParagraphElement>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());
  const writeToken = useRef(0);

  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [billDate, setBillDate] = useState(todayIso());
  const [payerId, setPayerId] = useState(boot.me.id);
  const [tableMinutes, setTableMinutes] = useState(360);
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanModel, setScanModel] = useState<string | null>(null);
  const [location, setLocation] = useState<DraftLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [findingPlace, setFindingPlace] = useState(false);
  const [locationNote, setLocationNote] = useState('');
  const scanToken = useRef(0);
  const locationRef = useRef<DraftLocation | null>(null);
  locationRef.current = location;
  const locationBlockRef = useRef<HTMLDivElement>(null);
  // Sinyal "peta udah sampai di titiknya" buat mulai isi item.
  const mapArrival = useRef<{
    ready: boolean;
    arrived: boolean;
    readyWaiters: (() => void)[];
    waiters: (() => void)[];
  }>({ ready: false, arrived: false, readyWaiters: [], waiters: [] });
  const [durationHint, setDurationHint] = useState(false);
  const [ask, setAsk] = useState<ScanAsk | null>(null);
  const [portionTargets, setPortionTargets] = useState<Record<string, string[]>>({});
  const [items, setItems] = useState<DraftItem[]>([
    newItem({ name: 'Meja billiard', category: 'table', splitMode: 'table_minutes' }),
  ]);
  const [picked, setPicked] = useState<Record<string, { on: boolean; minutes: number }>>({
    [boot.me.id]: { on: true, minutes: 360 },
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newMember, setNewMember] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [jarvisIndex, setJarvisIndex] = useState(() => randomJarvisIndex());
  const [writing, setWriting] = useState(false);
  // Murni tampilan: langkah yang dibuka, udah pernah lewat layar hasil scan, dan sheet yang kebuka.
  const [ui, setUi] = useState<{ step: Step; seen: boolean; sheet: Sheet | null }>({
    step: 1,
    seen: false,
    sheet: null,
  });

  function goStep(step: Step) {
    setUi((prev) => ({ step, seen: prev.seen || step > 1, sheet: null }));
    setError(''); // pesan error nempel di langkahnya; submit ngisi lagi setelah pindah.
    window.scrollTo(0, 0);
  }
  const openSheet = (sheet: Sheet) => setUi((prev) => ({ ...prev, sheet }));
  const closeSheet = () => setUi((prev) => ({ ...prev, sheet: null }));
  const resetSeen = () => setUi((prev) => ({ ...prev, seen: false }));

  useEffect(() => {
    if (!scanning) return;
    const id = window.setInterval(() => {
      setJarvisIndex((prev) => randomJarvisIndex(prev));
    }, 3000);
    return () => window.clearInterval(id);
  }, [scanning]);

  const festive = useFestive();
  const jarvisLine =
    festive.active && jarvisIndex % 3 === 0
      ? FESTIVE_JARVIS[jarvisIndex % FESTIVE_JARVIS.length]
      : JARVIS_LINES[jarvisIndex];
  const [scanDone, setScanDone] = useState(false);
  const showForm = manualMode || Boolean((photo || scanDone) && !scanning);

  const subtotal = items
    .filter((item) => !['tax', 'service', 'discount'].includes(item.category))
    .reduce((sum, item) => sum + item.total, 0);
  const tax = items.filter((i) => i.category === 'tax').reduce((s, i) => s + i.total, 0);
  const service = items.filter((i) => i.category === 'service').reduce((s, i) => s + i.total, 0);
  const discount = items.filter((i) => i.category === 'discount').reduce((s, i) => s + i.total, 0);
  const total = subtotal + tax + service - discount;
  const isBilliard = deriveBillType(items, 0) === 'billiard';

  const participants = boot.users.filter((user) => picked[user.id]?.on);
  const minuteSum = participants.reduce((sum, user) => sum + (picked[user.id]?.minutes ?? 0), 0);

  function toggleAskKey(field: 'blKeys' | 'drinkKeys', key: string) {
    setAsk((prev) => {
      if (!prev) return prev;
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key],
      };
    });
  }

  function applyAsk() {
    if (!ask) return;
    const { blKeys, drinkKeys } = ask;
    const nextItems = items.map((row) => {
      const isBL = blKeys.includes(row.key);
      if (isBL) {
        return {
          ...row,
          category: row.category === 'package' ? 'package' : 'table',
          splitMode: 'table_minutes',
        } satisfies DraftItem;
      }
      let category = row.category;
      if (category === 'table' || category === 'package') category = guessItemCategory(row.name);
      let splitMode: SplitMode = row.splitMode === 'table_minutes' ? 'equal' : row.splitMode;
      if (category === 'drink' && splitMode !== 'assigned') {
        splitMode = drinkKeys.includes(row.key) ? 'shared' : 'equal';
      }
      return {
        ...row,
        category,
        splitMode,
        sharedUserIds: splitMode === 'shared' ? null : row.sharedUserIds,
      } satisfies DraftItem;
    });
    setItems(nextItems);

    const adaMeja = deriveBillType(nextItems, 0) === 'billiard';
    if (!adaMeja) {
      setTableMinutes(0);
      setDurationHint(false);
      setPicked((prev) => {
        const copy: typeof prev = {};
        for (const [id, value] of Object.entries(prev)) copy[id] = { ...value, minutes: 0 };
        return copy;
      });
    } else if (tableMinutes === 0) {
      setDurationHint(true);
    }

    const blCount = blKeys.length;
    setScanNote(
      `JARVIS${scanModel ? ` (${scanModel})` : ''} nemu ${nextItems.length} item. ${
        blCount > 0
          ? `${blCount} item ditandai meja billiard, sisanya makanan/minuman biasa.${
              tableMinutes === 0 ? ' Jam main ga kebaca di struk, isi sendiri ya.' : ''
            }`
          : 'Nggak ada meja billiard — dicatat sebagai tagihan nongkrong.'
      } Cek lagi nominalnya ya.`,
    );
    setAsk(null);
  }

  async function writeScan(data: ScanData, model: string | null, mapReady?: Promise<void>) {
    const token = writeToken.current + 1;
    writeToken.current = token;
    const alive = () => writeToken.current === token;
    setWriting(true);

    const rows = data.items.map((item) =>
      newItem({
        name: '',
        category: item.category,
        total: 0,
        splitMode:
          item.category === 'table' || item.category === 'package'
            ? 'table_minutes'
            : ['tax', 'service', 'discount'].includes(item.category)
              ? 'shared'
              : 'equal',
      }),
    );
    if (rows.length > 0) setItems(rows);
    const hasTable = rows.some(
      (row) => row.category === 'table' || row.category === 'package',
    );

    await sleep(60);
    if (!alive()) return;

    if (data.billDate) setBillDate(data.billDate);

    if (data.merchant && !venue.trim()) setVenue(data.merchant);

    if (data.merchant && !title.trim()) {
      await typeText(data.merchant, setTitle, alive, 500);
      if (!alive()) return;
    }

    if (mapReady) {
      await mapReady;
      if (!alive()) return;
    }

    if (hasTable) {
      setDurationHint(!data.tableMinutes);
      setTableMinutes(0);
      setPicked((prev) => {
        const copy: typeof prev = {};
        for (const [id, value] of Object.entries(prev)) copy[id] = { ...value, minutes: 0 };
        return copy;
      });
      await slowScrollTo(minutesRef.current, alive, 300);
      if (!alive()) return;
      if (data.tableMinutes) {
        await countUp(
          data.tableMinutes,
          (value) => {
            setTableMinutes(value);
            setPicked((prev) => {
              const copy = { ...prev };
              for (const [id, entry] of Object.entries(copy)) {
                if (entry.on) copy[id] = { ...entry, minutes: value };
              }
              return copy;
            });
          },
          alive,
          480,
        );
        if (!alive()) return;
      }
    }

    for (const [index, row] of rows.entries()) {
      const item = data.items[index];
      // Per item maks ~0,8 detik: scroll 0,25 + ketik nama & hitung harga 0,5 (barengan).
      await slowScrollTo(itemRefs.current.get(row.key) ?? null, alive, ITEM_SCROLL_MS);
      if (!alive()) return;
      await Promise.all([
        typeText(item.name, (value) => patchItem(row.key, { name: value }), alive, ITEM_FILL_MS),
        countUp(item.total, (value) => patchItem(row.key, { total: value }), alive, ITEM_FILL_MS),
      ]);
      if (!alive()) return;
    }

    await slowScrollTo(bottomRef.current, alive, 600);
    setScanModel(model);
    if (rows.length === 0) {
      if (alive()) {
        setWriting(false);
        setScanNote('JARVIS ga nemu item di struk itu. Coba foto yang lebih jelas atau isi manual ya.');
      }
      return;
    }
    const blKeys = rows
      .filter((row, index) => {
        const name = data.items[index]?.name ?? '';
        return (
          row.category === 'table' ||
          (row.category === 'package' && looksLikeTable(name))
        );
      })
      .map((row) => row.key);
    const drinkCandidates = rows.filter((row, index) => {
      const name = data.items[index]?.name ?? '';
      return (
        row.category === 'drink' ||
        (!blKeys.includes(row.key) && row.category === 'package' && looksLikeDrink(name))
      );
    });
    if (alive()) {
      setWriting(false);
      setAsk({
        blKeys,
        drinkKeys: drinkCandidates.map((row) => row.key),
      });
    }
  }

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await takePhoto(file);
  }

  /** Foto struk masuk, dari galeri, kamera bawaan HP, atau jepretan kamera live. */
  async function takePhoto(file: File) {
    setScanError('');
    setScanNote('');
    setLocationNote('');
    try {
      // GPS harus dibaca dari file asli; setelah dikompres ke canvas EXIF-nya hilang.
      const gps = await readJpegGps(file).catch(() => null);
      // Foto baru: lokasi lama dari foto/struk sebelumnya ga berlaku lagi.
      setLocation((prev) =>
        gps
          ? { lat: gps.lat, lng: gps.lng, label: prev?.label ?? null, source: 'photo' }
          : prev && (prev.source === 'device' || prev.source === 'manual')
            ? prev
            : null,
      );
      const dataUrl = await fileToJpegDataUrl(file);
      setPhoto(dataUrl);
      await runScan(dataUrl, gps ? { lat: gps.lat, lng: gps.lng, label: null, source: 'photo' } : null);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Foto ga bisa dibaca.');
    }
  }

  // Nyambung lagi ke scan yang masih jalan di server kalau tab sempat di-reload
  // (misal iOS buang tab waktu HP dikunci).
  useEffect(() => {
    if (manualMode) return;
    const pending = loadPendingScan();
    if (!pending) return;
    if (pending.photo) setPhoto(pending.photo);
    if (pending.location) setLocation(pending.location);
    void followScan(pending.jobId, pending.photo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lokasi berubah = peta bakal terbang lagi.
  useEffect(() => {
    mapArrival.current.ready = false;
    mapArrival.current.arrived = false;
  }, [location?.lat, location?.lng]);

  function handleMapReady() {
    mapArrival.current.ready = true;
    for (const resolve of mapArrival.current.readyWaiters.splice(0)) resolve();
  }

  function handleMapArrive() {
    mapArrival.current.ready = true;
    mapArrival.current.arrived = true;
    for (const resolve of mapArrival.current.readyWaiters.splice(0)) resolve();
    for (const resolve of mapArrival.current.waiters.splice(0)) resolve();
  }

  /** Tunggu peta siap (maks MAP_LOAD_WAIT_MS), lalu tunggu terbangnya (maks MAP_FLY_WAIT_MS). */
  async function waitForMap(): Promise<void> {
    const state = mapArrival.current;
    if (state.arrived) return;
    if (!state.ready) {
      const loaded = await new Promise<boolean>((resolve) => {
        state.readyWaiters.push(() => resolve(true));
        setTimeout(() => resolve(false), MAP_LOAD_WAIT_MS);
      });
      if (!loaded) return; // peta kelamaan dimuat: item jalan aja
      if (state.arrived) return;
    }
    await new Promise<void>((resolve) => {
      state.waiters.push(resolve);
      setTimeout(resolve, MAP_FLY_WAIT_MS);
    });
  }

  async function runScan(dataUrl: string, gpsLocation: BillLocation | null = locationRef.current) {
    writeToken.current += 1;
    setWriting(false);
    setScanning(true);
    setJarvisIndex((prev) => randomJarvisIndex(prev));
    setScanError('');
    setScanNote('');
    let jobId: string;
    try {
      ({ jobId } = await api.startScan(dataUrl));
    } catch (err) {
      setScanning(false);
      setScanError(
        err instanceof ApiError
          ? err.message
          : 'Foto ga kekirim ke JARVIS. Cek sinyal terus Baca ulang ya.',
      );
      return;
    }
    savePendingScan({ jobId, startedAt: Date.now(), photo: dataUrl, location: gpsLocation });
    await followScan(jobId, dataUrl);
  }

  /** Tunggu hasil scan job; aman walau HP dikunci di tengah jalan. */
  async function followScan(jobId: string, dataUrl: string | null) {
    const token = scanToken.current + 1;
    scanToken.current = token;
    const alive = () => scanToken.current === token;
    setScanning(true);
    setScanError('');
    preloadMap();
    try {
      const result = await waitForScanJob(jobId, alive);
      if (!result || !alive()) return;
      clearPendingScan();
      mapArrival.current.ready = false;
      mapArrival.current.arrived = false;
      setScanning(false);
      setScanDone(true);
      // Urutan: lokasi dulu -> peta terbang 1,3 detik -> baru item diisi.
      await withTimeout(locateFromReceipt(result.data), GEOCODE_WAIT_MS);
      if (!alive()) return;
      // Peta terbang sambil judul diketik; item baru mulai setelah peta sampai.
      let mapReady: Promise<void> | undefined;
      if (locationRef.current) {
        mapReady = waitForMap();
        await sleep(30);
        void slowScrollTo(locationBlockRef.current, alive, 300);
      }
      await writeScan(result.data, result.model, mapReady);
    } catch (err) {
      if (!alive()) return;
      clearPendingScan();
      setScanning(false);
      if (!dataUrl) setPhoto(null);
      setWriting(false);
      setScanError(
        err instanceof ApiError
          ? err.message
          : 'JARVIS lagi ga bisa baca struk. Isi manual dulu ya, fotonya tetap kesimpan.',
      );
      requestAnimationFrame(() => {
        void slowScrollTo(formRef.current, () => true, 600);
      });
    }
  }

  /** Set lokasi + ref sekaligus (ref dipakai alur autofill sebelum render berikutnya). */
  function applyLocation(next: DraftLocation | null) {
    locationRef.current = next;
    setLocation(next);
  }

  /** Lokasi dari alamat/nama tempat di struk, kalau belum ada GPS foto. */
  async function locateFromReceipt(data: ScanData) {
    const current = locationRef.current;
    if (current && current.source === 'photo') {
      // GPS foto lebih akurat; cukup kasih nama tempatnya.
      if (data.merchant && !current.label) applyLocation({ ...current, label: data.merchant });
      return;
    }
    if (current && (current.source === 'device' || current.source === 'manual')) return;
    const query = [data.merchant, data.address].filter(Boolean).join(', ');
    if (!query) return;
    setFindingPlace(true);
    try {
      const { result } = await api.geocode(query);
      if (!result) {
        setLocationNote('Alamat di struk ga ketemu di peta. Pakai lokasi HP kalau lagi di tempatnya.');
        return;
      }
      // Jangan timpa kalau user udah set lokasi sendiri selama nunggu.
      if (locationRef.current && locationRef.current.source !== 'receipt') return;
      applyLocation({
        lat: result.lat,
        lng: result.lng,
        label: data.merchant ?? result.label.split(',')[0] ?? null,
        source: 'receipt',
        approximate: result.approximate,
      });
      setLocationNote(result.approximate ? 'Alamat persisnya ga ketemu, ini perkiraan kotanya.' : '');
    } catch {
      /* lokasi opsional; diem aja */
    } finally {
      setFindingPlace(false);
    }
  }

  function pickDeviceLocation() {
    if (!('geolocation' in navigator)) {
      setLocationNote('Browser ini ga bisa ambil lokasi.');
      return;
    }
    setLocating(true);
    setLocationNote('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: venue.trim() || locationRef.current?.label || null,
          source: 'device',
        });
      },
      (err) => {
        setLocating(false);
        setLocationNote(
          err.code === err.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Nyalain di pengaturan browser kalau mau pakai.'
            : 'Lokasi HP ga kebaca. Coba lagi di luar ruangan.',
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  function toggleUser(userId: string) {
    setPicked((prev) => {
      const current = prev[userId];
      const minutes = isBilliard ? tableMinutes : 0;
      return {
        ...prev,
        [userId]: current?.on
          ? { on: false, minutes: current.minutes }
          : { on: true, minutes: current?.minutes ?? minutes },
      };
    });
  }

  function setMinutes(userId: string, minutes: number) {
    setPicked((prev) => ({ ...prev, [userId]: { on: true, minutes } }));
  }

  function changePayer(id: string) {
    setPayerId(id);
    setPicked((prev) => ({
      ...prev,
      [id]: prev[id]?.on ? prev[id]! : { on: true, minutes: isBilliard ? tableMinutes : 0 },
    }));
  }

  async function addMember() {
    const name = newMember.trim();
    if (!name) return;
    setAddingMember(true);
    setError('');
    try {
      const created = await api.createUser(name);
      await refresh();
      setPicked((prev) => ({
        ...prev,
        [created.user.id]: {
          on: true,
          minutes: isBilliard ? tableMinutes : 0,
        },
      }));
      setNewMember('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal nambah orang.');
    } finally {
      setAddingMember(false);
    }
  }

  function patchItem(key: string, patch: Partial<DraftItem>) {
    setItems((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function changeItemMode(key: string, mode: SplitMode) {
    setItems((rows) => rows.map((row) => (row.key === key ? { ...row, splitMode: mode } : row)));
  }

  // Default: item lain sejenis (mis. paket bir lain) langsung kepilih.
  function targetsFor(item: DraftItem): string[] {
    return (
      portionTargets[item.key] ??
      items
        .filter((other) => other.key !== item.key && other.category === item.category)
        .map((other) => other.key)
    );
  }

  function applyPortionsTo(fromKey: string, keys: string[]) {
    setItems((rows) => {
      const from = rows.find((row) => row.key === fromKey);
      if (!from) return rows;
      return rows.map((row) =>
        keys.includes(row.key)
          ? { ...row, splitMode: 'portions' as const, portions: { ...from.portions } }
          : row,
      );
    });
  }

  function toggleSharedUser(key: string, userId: string) {
    setItems((rows) =>
      rows.map((row) => {
        if (row.key !== key) return row;
        const current = row.sharedUserIds ?? participants.map((user) => user.id);
        const next = current.includes(userId)
          ? current.filter((id) => id !== userId)
          : [...current, userId];
        return { ...row, sharedUserIds: next };
      }),
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writing) return;
    setError('');
    if (!title.trim()) {
      goStep(4);
      setError('Kasih judul dulu, misal "Billiard Sabtu".');
      return;
    }
    if (!items.some((item) => item.total > 0)) {
      goStep(3);
      setError('Isi minimal satu nominal item.');
      return;
    }
    const badPortions = items.find(
      (item) =>
        item.total > 0 &&
        item.splitMode === 'portions' &&
        Object.keys(cleanPortions(item.portions, participants.map((user) => user.id))).length === 0,
    );
    if (badPortions) {
      goStep(3);
      setError(`Item "${badPortions.name || 'tanpa nama'}": isi jatah per orang (berapa porsi/botol).`);
      return;
    }
    const badAssigned = items.find((item) => item.splitMode === 'assigned' && !item.assignedUserId);
    if (badAssigned) {
      goStep(3);
      setError(`Item "${badAssigned.name || 'tanpa nama'}" ditanggung siapa? Pilih orangnya.`);
      return;
    }

    const payload: CreateBillPayload = {
      title: title.trim(),
      venue: venue.trim() || null,
      location: location
        ? {
            lat: location.lat,
            lng: location.lng,
            label: venue.trim() || location.label,
            source: location.source,
          }
        : null,
      billDate,
      payerId,
      tableMinutes: isBilliard ? tableMinutes : 0,
      notes: notes.trim() || null,
      items: items
        .filter((item) => item.name.trim() && item.total > 0)
        .map((item) => ({
          name: item.name.trim(),
          category: item.category,
          total: item.total,
          splitMode:
            item.splitMode === 'table_minutes' &&
            item.category !== 'table' &&
            item.category !== 'package'
              ? 'equal'
              : item.splitMode,
          assignedUserId: item.splitMode === 'assigned' ? item.assignedUserId : null,
          noTax: item.noTax,
          portions:
            item.splitMode === 'portions'
              ? cleanPortions(
                  item.portions,
                  participants.map((user) => user.id),
                )
              : null,
          sharedUserIds:
            item.splitMode === 'shared'
              ? resolveSharedUsers(
                  item.sharedUserIds,
                  participants.map((user) => user.id),
                )
              : null,
        })),
      participants: participants.map((user) => ({
        userId: user.id,
        playMinutes: isBilliard ? picked[user.id]?.minutes ?? 0 : 0,
      })),
      photoDataUrl: photo,
      aiMeta: scanModel ? { model: scanModel } : undefined,
    };

    setSaving(true);
    try {
      const created = await api.createBill(payload);
      await refresh().catch(() => undefined);
      navigate(`/bills/${created.bill.id}`, { replace: true });
      celebrate('Tagihan jadi. Santa udah nyatet siapa nalangin.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal simpan tagihan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  }

  // Mode manual mulai dari peserta. Pertanyaan meja billiard muncul di atas langkah peserta.
  const view: Step = manualMode
    ? (Math.max(ui.step, 2) as Step)
    : ask && ui.step === 1
      ? 2
      : ui.step;
  // Hasil scan ditulis pelan-pelan di satu halaman utuh (lokasi, judul, durasi, item), baru masuk ke langkah-langkah.
  const autofill = view === 1 && scanDone && !scanning && !scanError && (writing || !ui.seen);
  const scanFailed = view === 1 && Boolean(scanError && photo) && !scanning;
  const participantIds = participants.map((user) => user.id);
  const sheet = ui.sheet;
  const sheetItem = sheet?.kind === 'item' ? items.find((item) => item.key === sheet.key) : undefined;
  const nameOf = (id: string) => boot.users.find((user) => user.id === id)?.name ?? '?';
  const locationText = location
    ? LOCATION_CAPTION[location.source] + (location.approximate ? ' · perkiraan' : '')
    : scanning || findingPlace
      ? 'JARVIS nyari…'
      : 'Belum ada';

  /** Siapa aja yang kena item ini (buat inisial di baris). */
  function sharersOf(item: DraftItem): string[] {
    if (item.splitMode === 'assigned') return item.assignedUserId ? [item.assignedUserId] : [];
    if (item.splitMode === 'portions') return Object.keys(cleanPortions(item.portions, participantIds));
    if (item.splitMode === 'shared') return resolveSharedUsers(item.sharedUserIds, participantIds);
    return participantIds;
  }

  const locationBlock = (
    <div ref={locationBlockRef} className="scroll-mt-3 space-y-2">
      {location ? (
        <LocationMap
          lat={location.lat}
          lng={location.lng}
          label={venue.trim() || location.label}
          caption={LOCATION_CAPTION[location.source] + (location.approximate ? ' · perkiraan' : '')}
          approximate={location.approximate}
          flyDurationMs={MAP_FLY_MS}
          onReady={handleMapReady}
          onArrive={handleMapArrive}
        />
      ) : (
        <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border-strong px-4 py-3">
          <MapPin size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          <p className="flex-1 text-xs leading-4 text-muted-foreground">
            {scanning || findingPlace
              ? 'JARVIS nyari lokasinya dari struk…'
              : 'Belum ada lokasi. Diambil dari GPS foto atau alamat di struk.'}
          </p>
        </div>
      )}
      <Button variant="secondary" className="w-full" onClick={pickDeviceLocation} disabled={locating}>
        {locating ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <LocateFixed size={14} aria-hidden />}
        {location ? 'Ganti ke lokasi HP' : 'Pakai lokasi sekarang'}
      </Button>
      {location && (
        <Button
          variant="outline"
          className="w-full text-danger hover:text-danger"
          onClick={() => {
            setLocation(null);
            setLocationNote('');
          }}
        >
          Hapus lokasi
        </Button>
      )}
      {locationNote && <p className="px-1 text-xs leading-4 text-muted-foreground">{locationNote}</p>}
    </div>
  );

  const infoRows = (
    <Group>
      <NavRow label="Judul" value={title || 'Belum diisi'} onClick={() => openSheet({ kind: 'info', focus: 'title' })} />
      <NavRow label="Tempat" value={venue || 'Belum diisi'} onClick={() => openSheet({ kind: 'info', focus: 'venue' })} />
      <NavRow
        label="Tanggal"
        value={billDate ? dateLabel(billDate) : 'Pilih tanggal'}
        onClick={() => openSheet({ kind: 'info', focus: 'date' })}
      />
      {!autofill && <NavRow label="Lokasi" value={locationText} onClick={() => openSheet({ kind: 'location' })} />}
      <NavRow label="Catatan" value={notes || 'Belum ada'} onClick={() => openSheet({ kind: 'info', focus: 'notes' })} />
    </Group>
  );

  const durationBlock = isBilliard && (
    <div ref={minutesRef} className="rounded-2xl border border-border px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span>Durasi meja</span>
        <span className="num text-sm text-muted-foreground">
          {tableMinutes > 0 ? minutesLabel(tableMinutes) : 'belum diisi'}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <AdaptiveStepper value={tableMinutes} min={0} max={Math.max(24 * 60, tableMinutes)} aria-label="Durasi meja">
          <AdaptiveStepperDecrement
            aria-label="Kurangi durasi meja 30 menit"
            onClick={(event) => {
              event.preventDefault();
              setTableMinutes((value) => stepMinutes(value, -30));
            }}
          />
          <AdaptiveStepperValue className="num px-1 text-sm">{(value) => minutesLabel(value)}</AdaptiveStepperValue>
          <AdaptiveStepperIncrement
            aria-label="Tambah durasi meja 30 menit"
            onClick={(event) => {
              event.preventDefault();
              setDurationHint(false);
              setTableMinutes((value) => stepMinutes(value, 30));
            }}
          />
        </AdaptiveStepper>
        <Button
          variant="outline"
          aria-label="Tambah durasi meja 1 jam"
          onClick={() => {
            setDurationHint(false);
            setTableMinutes((value) => stepMinutes(value, 60));
          }}
        >
          +1j
        </Button>
      </div>
      {durationHint && (
        <p className="mt-2 text-xs font-medium leading-4 text-danger">
          JARVIS ga nemu total jam main di struk. Isi pakai tombol di atas.
        </p>
      )}
    </div>
  );

  const itemList = (
    <Group>
      {items.map((item) => {
        const sharers = sharersOf(item);
        const extra = ['tax', 'service', 'discount'].includes(item.category);
        return (
          <div
            key={item.key}
            ref={(node) => {
              if (node) itemRefs.current.set(item.key, node);
              else itemRefs.current.delete(item.key);
            }}
          >
            <Button
              variant="ghost"
              pressScale={1}
              onClick={() => openSheet({ kind: 'item', key: item.key })}
              className="h-auto min-h-16 w-full justify-between gap-3 rounded-none px-4 py-2.5 text-left font-normal text-foreground"
            >
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-base font-medium', !item.name && 'text-muted-foreground')}>
                  {item.name || 'Nama item'}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] leading-4 text-muted-foreground">
                    {extra ? categoryLabel(item.category) : MODE_LABEL[item.splitMode]}
                  </span>
                  {!extra && (
                    <span className="flex min-w-0 -space-x-1 overflow-hidden">
                      {sharers.map((id) => (
                        <Avatar key={id} name={nameOf(id)} size={20} />
                      ))}
                    </span>
                  )}
                  {item.noTax && !extra && (
                    <span className="truncate text-[11px] text-muted-foreground">tanpa pajak</span>
                  )}
                </span>
              </span>
              <span className="num shrink-0 text-base font-semibold">{rupiah(item.total)}</span>
              <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-muted-foreground" aria-hidden />
            </Button>
          </div>
        );
      })}
      <Button
        variant="ghost"
        pressScale={1}
        onClick={() => {
          const item = newItem();
          setItems((rows) => [...rows, item]);
          openSheet({ kind: 'item', key: item.key });
        }}
        className="h-auto min-h-14 w-full justify-start gap-3 rounded-none rounded-b-2xl px-4 text-base text-foreground"
      >
        <Plus size={18} aria-hidden /> Tambah item
      </Button>
    </Group>
  );

  const totals = (
    <Group>
      <MoneyRow label="Subtotal" value={rupiah(subtotal)} />
      {tax > 0 && <MoneyRow label="Pajak" value={rupiah(tax)} />}
      {service > 0 && <MoneyRow label="Service" value={rupiah(service)} />}
      {discount > 0 && <MoneyRow label="Diskon" value={`− ${rupiah(discount)}`} className="text-success" />}
    </Group>
  );

  /** Ringkasan jam main di langkah Item & Cek: meja baru ketahuan setelah item diisi, jadi dikasih jalan balik. */
  const minutesSummary = isBilliard && (
    <Group>
      <NavRow
        label="Jam main"
        value={tableMinutes > 0 ? `meja ${minutesLabel(tableMinutes)} · total ${minutesLabel(minuteSum)}` : 'durasi belum diisi'}
        onClick={() => goStep(2)}
      />
    </Group>
  );

  const totalBar = (
    <div className="flex items-baseline justify-between gap-3 px-1">
      <span className="text-[13px] text-muted-foreground">Total · {items.length} item</span>
      <span className="num text-xl font-semibold">{rupiah(total)}</span>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader
        title={STEP_TITLE[view]}
        subtitle={view === 1 || (manualMode && view === 2) ? (manualMode ? 'Isi manual, tanpa foto struk' : 'Foto struk, JARVIS yang baca') : undefined}
        below={<StepProgress step={view} />}
        onBack={view === 1 || (manualMode && view === 2) ? undefined : () => goStep((view - 1) as Step)}
      />

      <form onSubmit={submit} className="flex flex-1 flex-col">
        {!manualMode && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                if (event.target.files?.length) resetSeen();
                void handlePhoto(event);
              }}
            />
            {/* Cadangan kalau kamera live ga dapet: buka kamera bawaan HP langsung. */}
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                if (event.target.files?.length) resetSeen();
                void handlePhoto(event);
              }}
            />
          </>
        )}

        <div ref={formRef} className="flex flex-1 scroll-mt-3 flex-col gap-3 px-4 pb-4 pt-3">
          {view === 1 && !manualMode && (
            <>
              {photo || scanning ? (
                <>
                  {photo && (
                    <div
                      className={cn(
                        'relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl border border-border',
                        autofill && 'w-full',
                      )}
                    >
                      <img
                        src={photo}
                        alt="Preview struk"
                        className={cn('max-h-52 max-w-full object-cover', autofill ? 'w-full' : 'min-w-36')}
                      />
                      {scanning && (
                        <motion.div
                          className="pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-accent/70 to-transparent"
                          initial={{ top: '-15%' }}
                          animate={{ top: '105%' }}
                          transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }}
                        />
                      )}
                    </div>
                  )}
                  {scanning && (
                    <>
                      <div className="text-center" role="status">
                        <p className="font-display text-xl font-semibold leading-[26px]">JARVIS lagi baca</p>
                        <p className="mt-1 min-h-10 text-[13px] leading-5 text-muted-foreground">{jarvisLine}</p>
                      </div>
                      <Group>
                        {['w-40', 'w-28', 'w-36'].map((width) => (
                          <div key={width} className="flex h-14 animate-pulse items-center justify-between px-4" aria-hidden>
                            <span className={cn('h-3 rounded-full bg-border-strong', width)} />
                            <span className="h-3 w-16 rounded-full bg-border-strong" />
                          </div>
                        ))}
                      </Group>
                      <p className="text-center text-[13px] leading-5 text-muted-foreground">
                        Boleh ditinggal. Scan jalan terus walau HP dikunci.
                      </p>
                    </>
                  )}
                </>
              ) : (
                <ReceiptCamera
                  progress={<StepProgress step={1} tone="camera" />}
                  onFile={(file) => {
                    resetSeen();
                    void takePhoto(file);
                  }}
                  onNativeCamera={() => cameraRef.current?.click()}
                  onGallery={() => fileRef.current?.click()}
                  onManual={() => navigate('/bills/new?manual=1')}
                  onClose={() => navigate(-1)}
                />
              )}

              {scanNote && !scanning && (
                <p className="px-1 text-center text-[13px] leading-5 text-muted-foreground">{scanNote}</p>
              )}
              {scanError && (
                <p
                  role="alert"
                  className="rounded-2xl border border-error-bd bg-error-bg px-4 py-3 text-center text-sm leading-5 text-error"
                >
                  {scanError}
                </p>
              )}

              {photo && !scanning && (
                <div className={cn('flex gap-2', scanFailed ? 'flex-col' : 'flex-row-reverse')}>
                  <Button
                    size={scanFailed ? 'lg' : 'md'}
                    variant={scanFailed ? 'primary' : 'secondary'}
                    className={cn(!scanFailed && 'flex-1')}
                    onClick={() => {
                      resetSeen();
                      if (photo) void runScan(photo);
                    }}
                  >
                    <Sparkles size={16} aria-hidden /> Baca ulang
                  </Button>
                  <Button
                    size={scanFailed ? 'lg' : 'md'}
                    variant="secondary"
                    className={cn(!scanFailed && 'flex-1')}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Camera size={16} aria-hidden /> Ganti foto
                  </Button>
                  {scanFailed && (
                    <Button size="lg" variant="secondary" onClick={() => goStep(2)}>
                      Isi manual
                    </Button>
                  )}
                </div>
              )}

              {autofill && (
                <>
                  {locationBlock}
                  {infoRows}
                  {durationBlock}
                  {itemList}
                  {totals}
                  <p ref={bottomRef} className="text-center text-xs text-muted-foreground">
                    Tiap perubahan masuk log.
                  </p>
                </>
              )}
            </>
          )}

          {view === 2 && showForm && (
            <>
              <div>
                <p className="mb-1.5 px-1 text-sm font-medium">Yang nalangin</p>
                <Select value={payerId} onValueChange={changePayer}>
                  <SelectTrigger className="h-12 border-border-strong text-base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72 overflow-y-auto">
                    {boot.users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {durationBlock}

              <Group>
                {boot.users.map((user) => {
                  const state = picked[user.id];
                  const on = Boolean(state?.on);
                  const minutes = state?.minutes ?? 0;
                  return (
                    <div key={user.id}>
                      <CheckRow label={user.name} checked={on} onToggle={() => toggleUser(user.id)}>
                        <Avatar name={user.name} size={36} tone={on ? 'ink' : 'soft'} />
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate text-base font-medium', !on && 'text-muted-foreground')}>
                            {user.name}
                          </span>
                          {user.id === payerId && (
                            <span className="block text-[13px] leading-4 text-muted-foreground">nalangin</span>
                          )}
                        </span>
                      </CheckRow>
                      {on && isBilliard && (
                        <div className="flex items-center justify-between gap-2 pb-3 pl-16 pr-4">
                          {/* min ngikutin nilai kalau udah <= 30, biar tombol kurang mati kayak sebelumnya. */}
                          <AdaptiveStepper
                            value={minutes}
                            min={Math.min(minutes, 30)}
                            max={Math.max(24 * 60, minutes)}
                            aria-label={`Jam main ${user.name}`}
                          >
                            <AdaptiveStepperDecrement
                              aria-label={`Kurangi jam main ${user.name} 30 menit`}
                              onClick={(event) => {
                                event.preventDefault();
                                setMinutes(user.id, stepMinutes(minutes, -30, 30));
                              }}
                            />
                            <AdaptiveStepperValue className="num px-1 text-sm">
                              {(value) => minutesLabel(value)}
                            </AdaptiveStepperValue>
                            <AdaptiveStepperIncrement
                              aria-label={`Tambah jam main ${user.name} 30 menit`}
                              onClick={(event) => {
                                event.preventDefault();
                                setMinutes(user.id, stepMinutes(minutes, 30));
                              }}
                            />
                          </AdaptiveStepper>
                          <Button
                            variant="outline"
                            aria-label={`Tambah jam main ${user.name} 1 jam`}
                            onClick={() => setMinutes(user.id, stepMinutes(minutes, 60))}
                          >
                            +1j
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="flex items-center gap-2 p-2">
                  <Input
                    className="min-w-0 flex-1"
                    classNames={FIELD}
                    value={newMember}
                    onChange={setNewMember}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void addMember();
                      }
                    }}
                    placeholder="Nama orang baru…"
                    aria-label="Nama orang baru"
                  />
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    aria-label="Tambah orang"
                    onClick={() => void addMember()}
                    disabled={addingMember || !newMember.trim()}
                  >
                    {addingMember ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden />
                    ) : (
                      <Plus size={16} aria-hidden />
                    )}
                  </Button>
                </div>
              </Group>

              {isBilliard && minuteSum === 0 && (
                <p className="rounded-2xl border border-info-bd bg-info-bg px-4 py-2.5 text-xs leading-4 text-info">
                  Jam main masih 0. Biaya meja dibagi rata dulu.
                </p>
              )}
            </>
          )}

          {view === 3 && showForm && (
            <>
              {minutesSummary}
              {itemList}
            </>
          )}

          {view === 4 && showForm && (
            <>
              {infoRows}
              {locationNote && <p className="px-1 text-xs leading-4 text-muted-foreground">{locationNote}</p>}
              {minutesSummary}
              {totals}
              <p className="text-center text-xs text-muted-foreground">Tiap perubahan masuk log.</p>
            </>
          )}
        </div>

        {showForm && !scanFailed && (
          <div className="sticky bottom-0 z-10 space-y-2 bg-background px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
            {error && (
              <p role="alert" className="px-1 text-sm leading-5 text-error">
                {error}
              </p>
            )}
            {view === 2 && (
              <p className="text-center text-[13px] text-muted-foreground">
                {participants.length} orang
                {isBilliard && minuteSum > 0 ? ` · ${minutesLabel(minuteSum)}` : ''}
              </p>
            )}
            {(view === 3 || view === 4) && totalBar}
            {/* key beda: biar tombol "Lanjut" ga berubah jadi tombol submit di tengah klik. */}
            {view === 4 ? (
              <Button key="save" type="submit" size="lg" className="w-full" disabled={saving || scanning || writing}>
                {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                {saving ? 'Nyimpen…' : writing ? 'JARVIS lagi nulis…' : 'Simpan tagihan'}
              </Button>
            ) : (
              <Button
                key="next"
                size="lg"
                className="w-full"
                disabled={writing || (view === 1 && findingPlace)}
                onClick={() => goStep((view + 1) as Step)}
              >
                {writing ? 'JARVIS lagi nulis…' : view === 3 ? 'Lanjut cek' : 'Lanjut'}
              </Button>
            )}
          </div>
        )}
      </form>

      <BottomSheet
        open={Boolean(ask)}
        // Sama kayak sebelumnya: harus dijawab, ga bisa ditutup.
        onOpenChange={() => undefined}
        snapPoints={['auto']}
        title="Ada meja billiard di struk ini?"
        description="Centang item yang buat meja billiard. Sisanya dianggap makanan atau minuman."
        labels={SHEET_LABELS}
      >
        {ask && (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 px-1 text-sm font-medium">Item meja billiard</p>
              <Group>
                {items.map((row) => (
                  <CheckRow
                    key={row.key}
                    label={`Meja billiard: ${row.name || 'tanpa nama'}`}
                    checked={ask.blKeys.includes(row.key)}
                    onToggle={() => toggleAskKey('blKeys', row.key)}
                  >
                    <span className="min-w-0 flex-1 truncate">{row.name || 'tanpa nama'}</span>
                    <span className="num shrink-0 text-muted-foreground">{rupiah(row.total)}</span>
                  </CheckRow>
                ))}
              </Group>
              <p className="mt-1.5 px-1 text-xs leading-4 text-muted-foreground">
                {ask.blKeys.length === 0
                  ? 'Ga ada yang dicentang = tagihan nongkrong, jam main ga dipakai.'
                  : `${ask.blKeys.length} item dihitung pakai jam main peserta.`}
              </p>
            </div>

            {items.some(
              (row) =>
                row.category === 'drink' ||
                (row.category === 'package' && !ask.blKeys.includes(row.key) && looksLikeDrink(row.name)),
            ) && (
              <div>
                <p className="mb-1.5 px-1 text-sm font-medium">Minuman patungan</p>
                <Group>
                  {items
                    .filter(
                      (row) =>
                        row.category === 'drink' ||
                        (row.category === 'package' && !ask.blKeys.includes(row.key) && looksLikeDrink(row.name)),
                    )
                    .map((row) => (
                      <CheckRow
                        key={row.key}
                        label={`Minuman patungan: ${row.name || 'tanpa nama'}`}
                        checked={ask.drinkKeys.includes(row.key)}
                        onToggle={() => toggleAskKey('drinkKeys', row.key)}
                      >
                        <span className="min-w-0 flex-1 truncate">{row.name || 'tanpa nama'}</span>
                        <span className="num shrink-0 text-muted-foreground">{rupiah(row.total)}</span>
                      </CheckRow>
                    ))}
                </Group>
                <p className="mt-1.5 px-1 text-xs leading-4 text-muted-foreground">
                  Yang dicentang dibagi bareng peserta. Yang enggak, bisa di-set &ldquo;Solo&rdquo; per item.
                </p>
              </div>
            )}

            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                applyAsk();
                setUi({ step: 2, seen: true, sheet: null });
                requestAnimationFrame(() => window.scrollTo(0, 0));
              }}
            >
              Lanjut cek tagihan
            </Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={Boolean(sheetItem)}
        onOpenChange={closeSheet}
        snapPoints={['auto']}
        title={sheetItem?.name || 'Item baru'}
        labels={SHEET_LABELS}
      >
        {sheetItem && (
          <div className="space-y-3 pt-1">
            <Input
              label="Nama"
              classNames={FIELD}
              value={sheetItem.name}
              onChange={(value) => patchItem(sheetItem.key, { name: value })}
              placeholder="Nama item"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Harga"
                classNames={{
                  field: 'border-border-strong',
                  input: 'num [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
                }}
                type="number"
                inputMode="numeric"
                min={0}
                value={sheetItem.total ? String(sheetItem.total) : ''}
                onChange={(value) => patchItem(sheetItem.key, { total: Number(value) || 0 })}
                placeholder="0"
              />
              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-sm font-medium">Kategori</span>
                <Select
                  value={sheetItem.category}
                  onValueChange={(value) => {
                    const category = value as ItemCategory;
                    patchItem(sheetItem.key, {
                      category,
                      splitMode:
                        category === 'table' || category === 'package'
                          ? 'table_minutes'
                          : sheetItem.splitMode === 'table_minutes'
                            ? 'equal'
                            : sheetItem.splitMode,
                    });
                  }}
                >
                  <SelectTrigger className="h-11 border-border-strong text-base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64 overflow-y-auto">
                    {CATEGORIES.map((category) => (
                      <SelectItem key={category} value={category}>
                        {categoryLabel(category)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <p className="mb-1.5 px-1 text-sm font-medium">Cara bagi</p>
              <Tabs<SplitMode> value={sheetItem.splitMode} onValueChange={(mode) => changeItemMode(sheetItem.key, mode)}>
                <TabsList
                  aria-label="Cara bagi"
                  className={cn(
                    'grid h-12 w-full gap-0 border border-border p-1',
                    sheetItem.category === 'table' || sheetItem.category === 'package'
                      ? 'grid-cols-5'
                      : 'grid-cols-4',
                  )}
                >
                  {(sheetItem.category === 'table' || sheetItem.category === 'package'
                    ? MODES
                    : MODES.filter((mode) => mode !== 'table_minutes')
                  ).map((mode) => (
                    <TabsTrigger key={mode} value={mode} className="h-[38px] w-full px-1 text-[13px]">
                      {MODE_LABEL[mode]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            {sheetItem.splitMode === 'assigned' && (
              <div>
                <p className="mb-1.5 px-1 text-xs text-muted-foreground">Ditanggung siapa?</p>
                <div className="flex flex-wrap gap-2">
                  {boot.users.map((user) => (
                    <Chip
                      key={user.id}
                      on={sheetItem.assignedUserId === user.id}
                      onClick={() =>
                        patchItem(sheetItem.key, {
                          assignedUserId: sheetItem.assignedUserId === user.id ? null : user.id,
                        })
                      }
                    >
                      {user.name}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            {sheetItem.splitMode === 'portions' && (
              <PortionPicker
                people={participants.map((user) => ({ id: user.id, name: user.name }))}
                value={sheetItem.portions}
                total={sheetItem.total}
                onChange={(next) => patchItem(sheetItem.key, { portions: next })}
                targets={items
                  .filter(
                    (other) =>
                      other.key !== sheetItem.key && !['tax', 'service', 'discount'].includes(other.category),
                  )
                  .map((other) => ({ key: other.key, label: other.name || 'tanpa nama' }))}
                selectedTargets={targetsFor(sheetItem)}
                onToggleTarget={(key) =>
                  setPortionTargets((prev) => {
                    const current = targetsFor(sheetItem);
                    return {
                      ...prev,
                      [sheetItem.key]: current.includes(key)
                        ? current.filter((entry) => entry !== key)
                        : [...current, key],
                    };
                  })
                }
                onApplyTargets={() => {
                  applyPortionsTo(sheetItem.key, targetsFor(sheetItem));
                  setPortionTargets((prev) => ({ ...prev, [sheetItem.key]: [] }));
                }}
              />
            )}

            {sheetItem.splitMode === 'shared' &&
              (() => {
                const selected = (sheetItem.sharedUserIds ?? participantIds).filter((id) =>
                  participantIds.includes(id),
                );
                return (
                  <div>
                    <Group>
                      {participants.map((user) => (
                        <CheckRow
                          key={user.id}
                          label={user.name}
                          checked={selected.includes(user.id)}
                          onToggle={() => toggleSharedUser(sheetItem.key, user.id)}
                        >
                          <Avatar name={user.name} size={28} />
                          <span className="min-w-0 flex-1 truncate">{user.name}</span>
                        </CheckRow>
                      ))}
                    </Group>
                    <p className="mt-1.5 px-1 text-xs leading-4 text-muted-foreground">
                      {selected.length === 0
                        ? 'Belum milih siapa-siapa — nanti dibagi rata semua.'
                        : `Dibagi ke ${selected.length} dari ${participants.length} peserta`}
                    </p>
                  </div>
                );
              })()}

            {!['tax', 'service', 'discount'].includes(sheetItem.category) && (
              <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border px-4">
                <span>Tanpa pajak & service</span>
                <Switch
                  checked={sheetItem.noTax}
                  onCheckedChange={(noTax) => patchItem(sheetItem.key, { noTax })}
                  ariaLabel="Tanpa pajak & service"
                />
              </div>
            )}

            <Button
              variant="secondary"
              size="lg"
              className="w-full text-danger"
              onClick={() => {
                setItems((rows) => rows.filter((row) => row.key !== sheetItem.key));
                closeSheet();
              }}
            >
              <Trash2 size={16} aria-hidden /> Hapus item
            </Button>
            <Button size="lg" className="w-full" onClick={closeSheet}>
              Selesai
            </Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={sheet?.kind === 'info'}
        onOpenChange={closeSheet}
        snapPoints={['auto']}
        title="Edit tagihan"
        labels={SHEET_LABELS}
      >
        {sheet?.kind === 'info' && (
          <div className="space-y-3 pt-1">
            <Input
              ref={titleRef}
              label="Judul"
              classNames={FIELD}
              autoFocus={sheet.focus === 'title'}
              value={title}
              onChange={setTitle}
              placeholder={isBilliard ? 'Billiard Sabtu' : 'Nongkrong malam'}
            />
            <Input
              label="Tempat"
              classNames={FIELD}
              autoFocus={sheet.focus === 'venue'}
              value={venue}
              onChange={setVenue}
              placeholder="Penam Billiard"
            />
            <label className="block">
              <span className="mb-1.5 block px-1 text-sm font-medium">Tanggal</span>
              <DateField value={billDate} onChange={setBillDate} />
            </label>
            <Input
              label="Catatan"
              classNames={FIELD}
              autoFocus={sheet.focus === 'notes'}
              value={notes}
              onChange={setNotes}
              placeholder="opsional"
            />
            <Button size="lg" className="w-full" onClick={closeSheet}>
              Selesai
            </Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={sheet?.kind === 'location'}
        onOpenChange={closeSheet}
        snapPoints={['auto']}
        title="Lokasi"
        labels={SHEET_LABELS}
      >
        {sheet?.kind === 'location' && <div className="pt-1">{locationBlock}</div>}
      </BottomSheet>
    </div>
  );
}
