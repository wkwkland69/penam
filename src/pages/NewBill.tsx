import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Camera,
  Check,
  LocateFixed,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  X,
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
import Avatar from '../components/Avatar';
import PortionPicker from '../components/PortionPicker';
import DateField from '../components/DateField';
import { cleanPortions, deriveBillType, resolveSharedUsers, stepMinutes } from '../../shared/split';
import { ApiError, api, waitForScanJob } from '../lib/api';
import { fileToJpegDataUrl } from '../lib/image';
import { readJpegGps } from '../lib/exif';
import { clearPendingScan, loadPendingScan, savePendingScan } from '../lib/pendingScan';
import LocationMap, { preloadMap } from '../components/LocationMap';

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
import { categoryLabel, minutesLabel, rupiah, todayIso } from '../lib/format';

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

export default function NewBill() {
  const { boot, refresh } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const manualMode = params.get('manual') === '1';
  const fileRef = useRef<HTMLInputElement>(null);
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
    if (!file) return;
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
      setError('Kasih judul dulu, misal "Billiard Sabtu".');
      return;
    }
    if (!items.some((item) => item.total > 0)) {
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
      setError(`Item "${badPortions.name || 'tanpa nama'}": isi jatah per orang (berapa porsi/botol).`);
      return;
    }
    const badAssigned = items.find((item) => item.splitMode === 'assigned' && !item.assignedUserId);
    if (badAssigned) {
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

  return (
    <div className="pb-28">
      <PageHeader
        title="Catat tagihan"
        subtitle={manualMode ? 'Isi manual, tanpa foto struk' : 'Foto struk, JARVIS yang baca'}
      />

      <form onSubmit={submit} className="space-y-3 px-4">
        {!manualMode && (
          <div className="sheet p-3.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhoto}
            />

            {photo || scanning ? (
              <div>
                {scanning && (
                  <div className="mb-2.5">
                    <p className="flex items-center gap-1.5 text-[0.78rem] font-semibold">
                      <Loader2 size={14} className="animate-spin" />
                      JARVIS lagi baca
                    </p>
                    <p className="mt-1 text-[0.75rem] leading-snug text-soft">{jarvisLine}</p>
                  </div>
                )}
                {photo && (
                <div className="relative overflow-hidden rounded-lg">
                  <img src={photo} alt="Preview struk" className="max-h-52 w-full object-cover" />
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
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost flex-1 py-2 text-xs"
                    onClick={() => fileRef.current?.click()}
                    disabled={scanning}
                  >
                    <Camera size={14} /> Ganti foto
                  </button>
                  <button
                    type="button"
                    className={`btn flex-1 py-2 text-xs ${scanError ? 'btn-accent' : 'btn-ghost'}`}
                    onClick={() => photo && void runScan(photo)}
                    disabled={scanning}
                  >
                    {scanning ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {scanning ? 'Baca…' : 'Baca ulang'}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn btn-primary w-full py-3"
                >
                  <Camera size={17} /> Foto struk
                </button>
                <p className="mt-2 text-center text-[0.7rem] leading-snug text-soft">
                  JARVIS baca item, harga, pajak, sama durasi meja.
                </p>
                <Link
                  to="/bills/new?manual=1"
                  className="mt-1 block text-center text-[0.7rem] font-semibold underline underline-offset-2"
                >
                  Ga ada struk? Isi manual
                </Link>
              </div>
            )}

            {scanNote && !scanning && (
              <p className="mt-3 text-[0.72rem] leading-snug text-soft">{scanNote}</p>
            )}
            {scanError && (
              <p className="mt-3 text-[0.72rem] leading-snug text-danger">{scanError}</p>
            )}
          </div>
        )}

        {showForm && (
          <>
            <div ref={formRef} className="sheet scroll-mt-3 space-y-2.5 p-3.5">
              <div ref={locationBlockRef} className="scroll-mt-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="label mb-0">Lokasi</span>
                  {location && (
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[0.68rem] font-semibold text-soft"
                      onClick={() => {
                        setLocation(null);
                        setLocationNote('');
                      }}
                    >
                      <X size={12} /> Hapus
                    </button>
                  )}
                </div>
                {location ? (
                  <LocationMap
                    lat={location.lat}
                    lng={location.lng}
                    label={venue.trim() || location.label}
                    caption={
                      LOCATION_CAPTION[location.source] + (location.approximate ? ' · perkiraan' : '')
                    }
                    approximate={location.approximate}
                    flyDurationMs={MAP_FLY_MS}
                    onReady={handleMapReady}
                    onArrive={handleMapArrive}
                  />
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5">
                    <MapPin size={15} className="shrink-0 text-soft" />
                    <p className="flex-1 text-[0.72rem] leading-snug text-soft">
                      {scanning || findingPlace
                        ? 'JARVIS nyari lokasinya dari struk…'
                        : 'Belum ada lokasi. Diambil dari GPS foto atau alamat di struk.'}
                    </p>
                  </div>
                )}
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    className="chip gap-1"
                    onClick={pickDeviceLocation}
                    disabled={locating}
                  >
                    {locating ? <Loader2 size={12} className="animate-spin" /> : <LocateFixed size={12} />}
                    {location ? 'Ganti ke lokasi HP' : 'Pakai lokasi sekarang'}
                  </button>
                </div>
                {locationNote && (
                  <p className="mt-1.5 text-[0.7rem] leading-snug text-soft">{locationNote}</p>
                )}
              </div>

              <label className="block">
                <span className="label">Judul</span>
                <input
                  ref={titleRef}
                  className="field"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={isBilliard ? 'Billiard Sabtu' : 'Nongkrong malam'}
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="label">Tempat</span>
                  <input
                    className="field"
                    value={venue}
                    onChange={(event) => setVenue(event.target.value)}
                    placeholder="Penam Billiard"
                  />
                </label>
                <label className="block">
                  <span className="label">Tanggal</span>
                  <DateField value={billDate} onChange={setBillDate} />
                </label>
              </div>


              <label className="block">
                <span className="label">Yang nalangin</span>
                <select
                  className="field"
                  value={payerId}
                  onChange={(event) => changePayer(event.target.value)}
                >
                  {boot.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </select>
              </label>

              {isBilliard && (
                <div ref={minutesRef}>
                  <div className="mb-1 flex items-baseline justify-between">
                    <span className="text-[0.7rem] font-semibold text-soft">Durasi meja</span>
                    <span className="num text-[0.85rem] font-bold">
                      {tableMinutes > 0 ? minutesLabel(tableMinutes) : 'belum diisi'}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      className="chip"
                      disabled={tableMinutes <= 0}
                      onClick={() => setTableMinutes((value) => stepMinutes(value, -30))}
                    >
                      −30m
                    </button>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => {
                        setDurationHint(false);
                        setTableMinutes((value) => stepMinutes(value, 30));
                      }}
                    >
                      +30m
                    </button>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => {
                        setDurationHint(false);
                        setTableMinutes((value) => stepMinutes(value, 60));
                      }}
                    >
                      +1j
                    </button>
                  </div>
                  {durationHint && (
                    <p className="mt-1.5 text-[0.7rem] font-semibold text-danger">
                      JARVIS ga nemu total jam main di struk. Isi pakai tombol di atas.
                    </p>
                  )}
                </div>
              )}

              <label className="block">
                <span className="label">Catatan</span>
                <input
                  className="field"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="opsional"
                />
              </label>
            </div>

            <div className="sheet p-3.5">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[0.95rem] font-bold">Item & harga</h2>
                <span className="num text-[0.72rem] text-soft">{items.length}</span>
              </div>

              <div className="mt-1 divide-y divide-line">
                {items.map((item) => {
                  const participantIds = participants.map((user) => user.id);
                  const sharedSelected = (item.sharedUserIds ?? participantIds).filter((id) =>
                    participantIds.includes(id),
                  );
                  return (
                    <div
                      key={item.key}
                      ref={(node) => {
                        if (node) itemRefs.current.set(item.key, node);
                        else itemRefs.current.delete(item.key);
                      }}
                      className="py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          className="field flex-1 text-sm"
                          value={item.name}
                          onChange={(event) => patchItem(item.key, { name: event.target.value })}
                          placeholder="Nama item"
                        />
                        <button
                          type="button"
                          onClick={() => setItems((rows) => rows.filter((row) => row.key !== item.key))}
                          className="flex h-8 w-8 shrink-0 items-center justify-center text-danger"
                          aria-label="Hapus item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <select
                          className="field text-xs"
                          value={item.category}
                          onChange={(event) => {
                            const category = event.target.value as ItemCategory;
                            patchItem(item.key, {
                              category,
                              splitMode:
                                category === 'table' || category === 'package'
                                  ? 'table_minutes'
                                  : item.splitMode === 'table_minutes'
                                    ? 'equal'
                                    : item.splitMode,
                            });
                          }}
                        >
                          {CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {categoryLabel(category)}
                            </option>
                          ))}
                        </select>
                        <input
                          className="field num text-right text-sm"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={item.total || ''}
                          onChange={(event) =>
                            patchItem(item.key, { total: Number(event.target.value) || 0 })
                          }
                          placeholder="0"
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {(item.category === 'table' || item.category === 'package'
                          ? MODES
                          : MODES.filter((mode) => mode !== 'table_minutes')
                        ).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className="chip"
                            data-active={item.splitMode === mode}
                            onClick={() => changeItemMode(item.key, mode)}
                          >
                            {MODE_LABEL[mode]}
                          </button>
                        ))}
                      </div>
                      {!['tax', 'service', 'discount'].includes(item.category) && (
                        <button
                          type="button"
                          className="chip mt-2"
                          data-active={item.noTax}
                          onClick={() => patchItem(item.key, { noTax: !item.noTax })}
                        >
                          Tanpa pajak & service
                        </button>
                      )}
                      {item.splitMode === 'assigned' && (
                        <select
                          className="field mt-2 text-xs"
                          value={item.assignedUserId ?? ''}
                          onChange={(event) =>
                            patchItem(item.key, { assignedUserId: event.target.value || null })
                          }
                        >
                          <option value="">Ditanggung siapa?</option>
                          {boot.users.map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {item.splitMode === 'portions' && (
                        <PortionPicker
                          people={participants.map((user) => ({ id: user.id, name: user.name }))}
                          value={item.portions}
                          total={item.total}
                          onChange={(next) => patchItem(item.key, { portions: next })}
                          targets={items
                            .filter(
                              (other) =>
                                other.key !== item.key &&
                                !['tax', 'service', 'discount'].includes(other.category),
                            )
                            .map((other) => ({ key: other.key, label: other.name || 'tanpa nama' }))}
                          selectedTargets={targetsFor(item)}
                          onToggleTarget={(key) =>
                            setPortionTargets((prev) => {
                              const current = targetsFor(item);
                              return {
                                ...prev,
                                [item.key]: current.includes(key)
                                  ? current.filter((entry) => entry !== key)
                                  : [...current, key],
                              };
                            })
                          }
                          onApplyTargets={() => {
                            applyPortionsTo(item.key, targetsFor(item));
                            setPortionTargets((prev) => ({ ...prev, [item.key]: [] }));
                          }}
                        />
                      )}
                      {item.splitMode === 'shared' && (
                        <div className="mt-2 rounded-lg bg-paper px-2.5 py-2">
                          <p className="text-[0.7rem] text-soft">
                            {sharedSelected.length === 0
                              ? 'Belum milih siapa-siapa — nanti dibagi rata semua.'
                              : `Dibagi ke ${sharedSelected.length} dari ${participants.length} peserta`}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {participants.map((user) => (
                              <button
                                key={user.id}
                                type="button"
                                className="chip"
                                data-active={sharedSelected.includes(user.id)}
                                onClick={() => toggleSharedUser(item.key, user.id)}
                              >
                                {user.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn btn-ghost mt-2 w-full py-2 text-xs"
                onClick={() => setItems((rows) => [...rows, newItem()])}
              >
                <Plus size={14} /> Tambah item
              </button>
            </div>

            <div className="sheet p-3.5">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[0.95rem] font-bold">Peserta</h2>
                <span className="num text-[0.72rem] text-soft">
                  {participants.length} orang
                  {isBilliard && minuteSum > 0 ? ` · ${minutesLabel(minuteSum)}` : ''}
                </span>
              </div>

              <div className="mt-1 divide-y divide-line">
                {boot.users.map((user) => {
                  const state = picked[user.id];
                  const on = Boolean(state?.on);
                  return (
                    <div key={user.id} className="py-2">
                      <button
                        type="button"
                        onClick={() => toggleUser(user.id)}
                        className="flex w-full items-center gap-2.5 text-left"
                      >
                        <Avatar name={user.name} size={26} tone={on ? 'ink' : 'soft'} />
                        <span className="flex-1 text-[0.85rem] font-semibold">
                          {user.name}
                          {user.id === payerId && (
                            <span className="ml-1.5 text-[0.7rem] font-normal text-soft">
                              nalangin
                            </span>
                          )}
                        </span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                            on ? 'border-ink bg-ink text-paper' : 'border-line text-transparent'
                          }`}
                        >
                          <Check size={12} strokeWidth={3} />
                        </span>
                      </button>
                      {on && isBilliard && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-9">
                          <span className="num shrink-0 whitespace-nowrap text-[0.75rem] font-semibold">
                            {minutesLabel(state?.minutes ?? 0)}
                          </span>
                          <button
                            type="button"
                            className="chip"
                            disabled={(state?.minutes ?? 0) <= 30}
                            onClick={() => setMinutes(user.id, stepMinutes(state?.minutes ?? 0, -30, 30))}
                          >
                            −30m
                          </button>
                          <button
                            type="button"
                            className="chip"
                            onClick={() => setMinutes(user.id, stepMinutes(state?.minutes ?? 0, 30))}
                          >
                            +30m
                          </button>
                          <button
                            type="button"
                            className="chip"
                            onClick={() => setMinutes(user.id, stepMinutes(state?.minutes ?? 0, 60))}
                          >
                            +1j
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex gap-2 border-t border-line pt-2.5">
                <input
                  className="field text-xs"
                  value={newMember}
                  onChange={(event) => setNewMember(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void addMember();
                    }
                  }}
                  placeholder="Nama orang baru…"
                />
                <button
                  type="button"
                  className="btn btn-ghost shrink-0 px-3 py-2 text-xs"
                  onClick={() => void addMember()}
                  disabled={addingMember || !newMember.trim()}
                >
                  {addingMember ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                </button>
              </div>

              {isBilliard && minuteSum === 0 && (
                <p className="mt-2 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[0.72rem] leading-snug">
                  Jam main masih 0. Biaya meja dibagi rata dulu.
                </p>
              )}
            </div>

            <div className="sheet p-3.5">
              <div className="space-y-1 text-[0.8rem]">
                <div className="flex items-center justify-between">
                  <span className="text-soft">Subtotal</span>
                  <span className="num">{rupiah(subtotal)}</span>
                </div>
                {tax > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-soft">Pajak</span>
                    <span className="num">{rupiah(tax)}</span>
                  </div>
                )}
                {service > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-soft">Service</span>
                    <span className="num">{rupiah(service)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-soft">Diskon</span>
                    <span className="num text-ok">− {rupiah(discount)}</span>
                  </div>
                )}
              </div>
              <div className="mt-2 flex items-end justify-between border-t border-line pt-2.5">
                <span className="text-[0.8rem] text-soft">Total</span>
                <span className="num text-xl font-black">{rupiah(total)}</span>
              </div>
            </div>

            {error && <p className="text-xs text-danger">{error}</p>}

            <button
              type="submit"
              className="btn btn-primary w-full py-3"
              disabled={saving || scanning || writing}
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : null}
              {saving ? 'Nyimpen…' : writing ? 'JARVIS lagi nulis…' : 'Simpan tagihan'}
            </button>
            <p
              ref={bottomRef}
              className="pb-2 text-center text-[0.68rem] text-soft"
            >
              Tiap perubahan masuk log.
            </p>
          </>
        )}
      </form>

      {ask && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-3 pb-3 sm:items-center">
          <div className="sheet max-h-[85vh] w-full max-w-md space-y-3.5 overflow-y-auto p-4">
            <div>
              <h2 className="text-base font-bold leading-snug">Ada meja billiard di struk ini?</h2>
              <p className="mt-1 text-[0.75rem] leading-snug text-soft">
                Centang item yang buat meja billiard. Sisanya dianggap makanan atau minuman.
              </p>
            </div>

            <div>
              <p className="label">Item meja billiard</p>
              <div className="flex flex-wrap gap-1.5">
                {items.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className="chip"
                    data-active={ask.blKeys.includes(row.key)}
                    onClick={() => toggleAskKey('blKeys', row.key)}
                  >
                    {row.name || 'tanpa nama'}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[0.7rem] leading-snug text-soft">
                {ask.blKeys.length === 0
                  ? 'Ga ada yang dicentang = tagihan nongkrong, jam main ga dipakai.'
                  : `${ask.blKeys.length} item dihitung pakai jam main peserta.`}
              </p>
            </div>

            {items.some(
              (row) =>
                row.category === 'drink' ||
                (row.category === 'package' &&
                  !ask.blKeys.includes(row.key) &&
                  looksLikeDrink(row.name)),
            ) && (
              <div>
                <p className="label">Minuman patungan</p>
                <div className="flex flex-wrap gap-1.5">
                  {items
                    .filter(
                      (row) =>
                        row.category === 'drink' ||
                        (row.category === 'package' &&
                          !ask.blKeys.includes(row.key) &&
                          looksLikeDrink(row.name)),
                    )
                    .map((row) => (
                      <button
                        key={row.key}
                        type="button"
                        className="chip"
                        data-active={ask.drinkKeys.includes(row.key)}
                        onClick={() => toggleAskKey('drinkKeys', row.key)}
                      >
                        {row.name || 'tanpa nama'}
                      </button>
                    ))}
                </div>
                <p className="mt-1 text-[0.7rem] leading-snug text-soft">
                  Yang dicentang dibagi bareng peserta. Yang enggak, bisa di-set &ldquo;Solo&rdquo;
                  per item.
                </p>
              </div>
            )}

            <button type="button" className="btn btn-primary w-full" onClick={applyAsk}>
              Lanjut cek tagihan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
