import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";

/* =====================================================================
 * Tipe dan data
 * ===================================================================== */

type Fungsi = "struk" | "dapur" | "bar";
type Koneksi = "usb" | "bluetooth" | "serial" | "jaringan";
type Potong = "tidak" | "sebagian" | "penuh";
type Status = "belum" | "proses" | "tersambung";

interface Printer {
  id: string;
  nama: string;
  fungsi: Fungsi;
  koneksi: Koneksi;
  ip: string; // khusus jaringan
  port: number; // khusus jaringan
  baud: number; // khusus serial
  kertas: "58" | "80";
  potong: Potong;
  salinan: number;
}

interface Scanner {
  akhiran: "enter" | "tab" | "tidak";
  awalan: string;
  panjangMin: number;
  jedaMaks: number; // ms antar karakter; lebih lambat dianggap ketikan manual
  bip: boolean;
  kamera: boolean;
}

interface Laci {
  printerId: string;
  pin: "2" | "5";
  durasi: number; // ms
}

/** Sambungan aktif ke satu printer. Disimpan di memori, tidak di localStorage. */
interface Sambungan {
  label: string;
  kirim: (data: Uint8Array) => Promise<void>;
  putus: () => Promise<void>;
}

/**
 * Browser tidak bisa membuka koneksi TCP mentah (port 9100) ke printer LAN.
 * Berikan fungsi ini jika Anda punya layanan cetak lokal (print agent / backend)
 * yang meneruskan byte ESC/POS ke host:port.
 */
export interface PerangkatPrinterPageProps {
  kirimJaringan?: (host: string, port: number, data: Uint8Array) => Promise<void>;
}

const NAMA_FUNGSI: Record<Fungsi, string> = { struk: "Struk kasir", dapur: "Dapur", bar: "Bar" };
const NAMA_KONEKSI: Record<Koneksi, string> = { usb: "USB", bluetooth: "Bluetooth", serial: "Serial", jaringan: "Jaringan" };

const SCANNER_AWAL: Scanner = { akhiran: "enter", awalan: "", panjangMin: 3, jedaMaks: 50, bip: true, kamera: false };
const LACI_AWAL: Laci = { printerId: "", pin: "2", durasi: 100 };

const KUNCI = "perangkat-printer-pos";

function muat(): { printer: Printer[]; scanner: Scanner; laci: Laci } {
  try {
    const d = JSON.parse(localStorage.getItem(KUNCI) ?? "");
    return {
      printer: Array.isArray(d.printer) ? d.printer : [],
      scanner: { ...SCANNER_AWAL, ...d.scanner },
      laci: { ...LACI_AWAL, ...d.laci },
    };
  } catch {
    return { printer: [], scanner: SCANNER_AWAL, laci: LACI_AWAL };
  }
}

const uid = () => Math.random().toString(36).slice(2, 10);

/* =====================================================================
 * ESC/POS
 * ===================================================================== */

const ESC = 0x1b;
const GS = 0x1d;

const ascii = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");

function bangunTes(p: Printer): Uint8Array {
  const lebar = p.kertas === "58" ? 32 : 48;
  const out: number[] = [];
  const raw = (...x: number[]) => out.push(...x);
  const teks = (s: string) => {
    for (const c of ascii(s)) out.push(c.charCodeAt(0));
    out.push(0x0a);
  };
  const dua = (a: string, b: string) => teks(a + " ".repeat(Math.max(1, lebar - a.length - b.length)) + b);

  raw(ESC, 0x40); // inisialisasi
  raw(ESC, 0x61, 1, ESC, 0x45, 1); // tengah, tebal
  teks("UJI CETAK");
  raw(ESC, 0x45, 0);
  teks(p.nama);
  raw(ESC, 0x61, 0); // kiri
  teks("-".repeat(lebar));
  dua("Fungsi", NAMA_FUNGSI[p.fungsi]);
  dua("Koneksi", NAMA_KONEKSI[p.koneksi]);
  dua("Kertas", `${p.kertas} mm`);
  dua("Waktu", new Date().toLocaleString("id-ID"));
  teks("-".repeat(lebar));
  teks("Jika teks ini terbaca jelas,");
  teks("printer siap dipakai.");
  raw(0x0a, 0x0a, 0x0a, 0x0a);
  if (p.potong === "penuh") raw(GS, 0x56, 0x00);
  if (p.potong === "sebagian") raw(GS, 0x56, 0x01);
  return new Uint8Array(out);
}

function bangunBukaLaci(l: Laci): Uint8Array {
  const t1 = Math.min(255, Math.max(1, Math.round(l.durasi / 2)));
  return new Uint8Array([ESC, 0x70, l.pin === "2" ? 0 : 1, t1, 250]);
}

/* =====================================================================
 * Driver koneksi (WebUSB, Web Bluetooth, Web Serial)
 * ===================================================================== */

interface UsbDev {
  productName?: string;
  configuration: { interfaces: { interfaceNumber: number; alternates: { interfaceClass: number; endpoints: { endpointNumber: number; direction: string }[] }[] }[] } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<unknown>;
}
interface BtChar {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(d: Uint8Array): Promise<void>;
  writeValueWithoutResponse(d: Uint8Array): Promise<void>;
}
interface BtDev {
  name?: string;
  gatt?: {
    connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<BtChar[]> }[]> }>;
    disconnect(): void;
  };
}
interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: { getWriter(): { write(d: Uint8Array): Promise<void>; releaseLock(): void } } | null;
}
interface NavPerangkat {
  usb?: { requestDevice(o: { filters: unknown[] }): Promise<UsbDev> };
  serial?: { requestPort(): Promise<SerialPortLike> };
  bluetooth?: { requestDevice(o: { acceptAllDevices: boolean; optionalServices: string[] }): Promise<BtDev> };
}

const nav = (): NavPerangkat => (typeof navigator === "undefined" ? {} : (navigator as unknown as NavPerangkat));

// Layanan umum printer thermal BLE. Tambahkan UUID lain jika printer Anda memakai layanan berbeda.
const LAYANAN_BLE = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

async function hubungkanUsb(): Promise<Sambungan> {
  const api = nav().usb;
  if (!api) throw new Error("Browser ini tidak mendukung WebUSB.");
  const dev = await api.requestDevice({ filters: [] });
  await dev.open();
  if (!dev.configuration) await dev.selectConfiguration(1);

  const antarmuka = dev.configuration?.interfaces ?? [];
  let nomor = -1;
  let ujung = -1;
  // Utamakan antarmuka kelas printer (7), lalu antarmuka apa pun yang punya endpoint OUT.
  for (const kelas of [7, -1]) {
    for (const i of antarmuka) {
      const alt = i.alternates.find((a) => (kelas === -1 || a.interfaceClass === kelas) && a.endpoints.some((e) => e.direction === "out"));
      if (alt) {
        nomor = i.interfaceNumber;
        ujung = alt.endpoints.find((e) => e.direction === "out")!.endpointNumber;
        break;
      }
    }
    if (nomor >= 0) break;
  }
  if (nomor < 0) {
    await dev.close();
    throw new Error("Perangkat USB ini tidak punya jalur kirim data ke printer.");
  }
  await dev.claimInterface(nomor);

  return {
    label: dev.productName ?? "Printer USB",
    kirim: async (b) => {
      for (let i = 0; i < b.length; i += 4096) await dev.transferOut(ujung, b.slice(i, i + 4096));
    },
    putus: () => dev.close(),
  };
}

async function hubungkanBluetooth(): Promise<Sambungan> {
  const api = nav().bluetooth;
  if (!api) throw new Error("Browser ini tidak mendukung Web Bluetooth.");
  const dev = await api.requestDevice({ acceptAllDevices: true, optionalServices: LAYANAN_BLE });
  const server = await dev.gatt!.connect();
  let tulis: BtChar | undefined;
  for (const s of await server.getPrimaryServices()) {
    tulis = (await s.getCharacteristics()).find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (tulis) break;
  }
  if (!tulis) {
    dev.gatt!.disconnect();
    throw new Error("Printer ini tidak bisa diakses lewat Bluetooth LE. Printer Bluetooth klasik (SPP) tidak didukung browser; pakai USB atau jaringan.");
  }
  const t = tulis;
  return {
    label: dev.name ?? "Printer Bluetooth",
    kirim: async (b) => {
      for (let i = 0; i < b.length; i += 100) {
        const bagian = b.slice(i, i + 100);
        if (t.properties.writeWithoutResponse) await t.writeValueWithoutResponse(bagian);
        else await t.writeValue(bagian);
      }
    },
    putus: async () => dev.gatt!.disconnect(),
  };
}

async function hubungkanSerial(baud: number): Promise<Sambungan> {
  const api = nav().serial;
  if (!api) throw new Error("Browser ini tidak mendukung Web Serial.");
  const port = await api.requestPort();
  await port.open({ baudRate: baud });
  return {
    label: `Port serial ${baud} baud`,
    kirim: async (b) => {
      if (!port.writable) throw new Error("Port serial tidak bisa ditulis.");
      const w = port.writable.getWriter();
      try {
        await w.write(b);
      } finally {
        w.releaseLock();
      }
    },
    putus: () => port.close(),
  };
}

async function hubungkanJaringan(p: Printer, kirimJaringan: PerangkatPrinterPageProps["kirimJaringan"]): Promise<Sambungan> {
  if (!kirimJaringan) {
    throw new Error("Printer jaringan butuh layanan cetak lokal (print agent). Teruskan fungsi `kirimJaringan` ke halaman ini.");
  }
  await kirimJaringan(p.ip, p.port, new Uint8Array([ESC, 0x40])); // uji: kirim perintah inisialisasi
  return {
    label: `${p.ip}:${p.port}`,
    kirim: (b) => kirimJaringan(p.ip, p.port, b),
    putus: async () => undefined,
  };
}

function hubungkan(p: Printer, kirimJaringan: PerangkatPrinterPageProps["kirimJaringan"]): Promise<Sambungan> {
  switch (p.koneksi) {
    case "usb":
      return hubungkanUsb();
    case "bluetooth":
      return hubungkanBluetooth();
    case "serial":
      return hubungkanSerial(p.baud);
    case "jaringan":
      return hubungkanJaringan(p, kirimJaringan);
  }
}

function pesanGalat(e: unknown): string {
  if (e instanceof DOMException && (e.name === "NotFoundError" || e.name === "AbortError")) return "Pemilihan perangkat dibatalkan.";
  if (e instanceof DOMException && e.name === "SecurityError") return "Akses ditolak. Gunakan HTTPS dan izinkan akses perangkat.";
  if (e instanceof DOMException && e.name === "NetworkError") return "Perangkat tidak merespons. Periksa kabel, daya, dan apakah printer dipakai aplikasi lain.";
  return e instanceof Error ? e.message : "Terjadi kesalahan yang tidak diketahui.";
}

/* =====================================================================
 * Gaya dan komponen dasar (selaras dengan halaman Pengguna & Profil Saya)
 * ===================================================================== */

const fokus =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-app-text/50 focus-visible:ring-offset-1";

const inputCls =
  "w-full rounded-lg border border-app-text/15 bg-transparent px-3 py-2 text-sm text-app-text outline-none transition focus:border-app-text/50 disabled:cursor-not-allowed disabled:opacity-60";

const tombol = `rounded-lg bg-app-text px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50 dark:text-black ${fokus}`;

const tombolPolos = `rounded-lg border border-app-text/15 px-4 py-2 text-sm font-medium text-app-text transition hover:bg-app-text/5 disabled:opacity-50 ${fokus}`;

const tautan = `text-sm text-app-muted underline-offset-4 transition hover:text-app-text hover:underline disabled:opacity-40 disabled:hover:no-underline ${fokus}`;

function Dialog({ judul, onClose, children }: { judul: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="judul-dialog"
      className="w-full max-w-md rounded-xl bg-white p-0 text-app-text shadow-xl backdrop:bg-black/40 dark:bg-slate-900"
    >
      <div className="p-6">
        <h2 id="judul-dialog" className="mb-4 text-base font-semibold">
          {judul}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

function Kolom({ label, id, galat, bantuan, children }: { label: string; id: string; galat?: string; bantuan?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-app-text">
        {label}
      </label>
      {children}
      {bantuan && !galat && <p className="text-xs text-app-muted">{bantuan}</p>}
      {galat && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {galat}
        </p>
      )}
    </div>
  );
}

function Baris({ label, bantuan, htmlFor, children }: { label: string; bantuan?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-app-border py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="max-w-sm">
        <label htmlFor={htmlFor} className="text-sm font-medium text-app-text">
          {label}
        </label>
        {bantuan && <p className="text-sm text-app-muted">{bantuan}</p>}
      </div>
      <div className="w-full shrink-0 sm:w-56">{children}</div>
    </div>
  );
}

function Saklar({ id, nilai, onChange }: { id: string; nilai: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={nilai}
      onClick={() => onChange(!nilai)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors sm:float-right ${fokus} ${
        nilai ? "bg-app-text" : "bg-app-text/20"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform dark:bg-black ${
          nilai ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

/* =====================================================================
 * Form printer
 * ===================================================================== */

const ipValid = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every((n) => Number(n) <= 255);

function FormPrinter({
  awal,
  printer,
  dukung,
  onSimpan,
  onClose,
}: {
  awal: Printer | null;
  printer: Printer[];
  dukung: Record<Koneksi, boolean>;
  onSimpan: (p: Printer) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState<Printer>(
    awal ?? {
      id: uid(),
      nama: "",
      fungsi: printer.some((p) => p.fungsi === "struk") ? "dapur" : "struk",
      koneksi: dukung.usb ? "usb" : "jaringan",
      ip: "",
      port: 9100,
      baud: 9600,
      kertas: "58",
      potong: "sebagian",
      salinan: 1,
    },
  );
  const [g, setG] = useState<Record<string, string>>({});
  const ubah = <K extends keyof Printer>(k: K, v: Printer[K]) => setF((c) => ({ ...c, [k]: v }));

  function kirim(e: FormEvent) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!f.nama.trim()) x.nama = "Nama printer wajib diisi.";
    else if (printer.some((p) => p.id !== f.id && p.nama.toLowerCase() === f.nama.trim().toLowerCase()))
      x.nama = "Nama printer sudah dipakai.";
    if (f.koneksi === "jaringan") {
      if (!ipValid(f.ip)) x.ip = "Alamat IP tidak valid, contoh 192.168.1.50.";
      if (!Number.isInteger(f.port) || f.port < 1 || f.port > 65535) x.port = "Port harus 1 sampai 65535.";
    }
    if (!Number.isInteger(f.salinan) || f.salinan < 1 || f.salinan > 5) x.salinan = "Jumlah salinan 1 sampai 5.";
    setG(x);
    if (Object.keys(x).length) return;
    onSimpan({ ...f, nama: f.nama.trim(), ip: f.ip.trim() });
  }

  const opsiKoneksi = (k: Koneksi) => (
    <option key={k} value={k} disabled={!dukung[k]}>
      {NAMA_KONEKSI[k]}
      {dukung[k] ? "" : " (tidak didukung browser ini)"}
    </option>
  );

  return (
    <form onSubmit={kirim} noValidate className="space-y-4">
      <Kolom label="Nama printer" id="pr-nama" galat={g.nama}>
        <input id="pr-nama" value={f.nama} onChange={(e) => ubah("nama", e.target.value)} className={inputCls} />
      </Kolom>
      <Kolom label="Fungsi" id="pr-fungsi" bantuan="Struk kasir dipakai untuk struk pelanggan. Dapur dan Bar untuk tiket pesanan.">
        <select id="pr-fungsi" value={f.fungsi} onChange={(e) => ubah("fungsi", e.target.value as Fungsi)} className={inputCls}>
          {(Object.keys(NAMA_FUNGSI) as Fungsi[]).map((k) => (
            <option key={k} value={k}>
              {NAMA_FUNGSI[k]}
            </option>
          ))}
        </select>
      </Kolom>
      <Kolom
        label="Koneksi"
        id="pr-koneksi"
        bantuan={
          f.koneksi === "bluetooth"
            ? "Hanya printer Bluetooth LE. Printer Bluetooth klasik tidak bisa diakses browser."
            : f.koneksi === "jaringan"
              ? "Butuh layanan cetak lokal (print agent) karena browser tidak bisa mengakses port printer langsung."
              : "Perangkat dipilih dari jendela browser saat Anda menekan Hubungkan."
        }
      >
        <select id="pr-koneksi" value={f.koneksi} onChange={(e) => ubah("koneksi", e.target.value as Koneksi)} className={inputCls}>
          {(["usb", "bluetooth", "serial", "jaringan"] as Koneksi[]).map(opsiKoneksi)}
        </select>
      </Kolom>

      {f.koneksi === "jaringan" && (
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <Kolom label="Alamat IP" id="pr-ip" galat={g.ip}>
            <input id="pr-ip" inputMode="decimal" placeholder="192.168.1.50" value={f.ip} onChange={(e) => ubah("ip", e.target.value)} className={inputCls} />
          </Kolom>
          <Kolom label="Port" id="pr-port" galat={g.port}>
            <input id="pr-port" type="number" value={Number.isNaN(f.port) ? "" : f.port} onChange={(e) => ubah("port", e.target.value === "" ? NaN : Number(e.target.value))} className={inputCls} />
          </Kolom>
        </div>
      )}

      {f.koneksi === "serial" && (
        <Kolom label="Baud rate" id="pr-baud" bantuan="Samakan dengan pengaturan printer. Umumnya 9600 atau 115200.">
          <select id="pr-baud" value={f.baud} onChange={(e) => ubah("baud", Number(e.target.value))} className={inputCls}>
            {[9600, 19200, 38400, 57600, 115200].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Kolom>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Kolom label="Lebar kertas" id="pr-kertas">
          <select id="pr-kertas" value={f.kertas} onChange={(e) => ubah("kertas", e.target.value as "58" | "80")} className={inputCls}>
            <option value="58">58 mm</option>
            <option value="80">80 mm</option>
          </select>
        </Kolom>
        <Kolom label="Jumlah salinan" id="pr-salinan" galat={g.salinan}>
          <input id="pr-salinan" type="number" min={1} max={5} value={Number.isNaN(f.salinan) ? "" : f.salinan} onChange={(e) => ubah("salinan", e.target.value === "" ? NaN : Number(e.target.value))} className={inputCls} />
        </Kolom>
      </div>
      <Kolom label="Pemotong kertas" id="pr-potong">
        <select id="pr-potong" value={f.potong} onChange={(e) => ubah("potong", e.target.value as Potong)} className={inputCls}>
          <option value="tidak">Tidak ada pemotong</option>
          <option value="sebagian">Potong sebagian</option>
          <option value="penuh">Potong penuh</option>
        </select>
      </Kolom>

      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} className={tombolPolos}>
          Batal
        </button>
        <button type="submit" className={tombol}>
          Simpan
        </button>
      </div>
    </form>
  );
}

/* =====================================================================
 * Uji pindai scanner
 * ===================================================================== */

function bip() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    o.frequency.value = 1200;
    o.connect(ctx.destination);
    o.start();
    setTimeout(() => {
      o.stop();
      void ctx.close();
    }, 80);
  } catch {
    // audio tidak tersedia; abaikan
  }
}

interface HasilPindai {
  kode: string;
  rata: number;
  cepat: boolean;
  valid: boolean;
}

function UjiPindai({ s }: { s: Scanner }) {
  const ref = useRef<HTMLInputElement>(null);
  const waktu = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [riwayat, setRiwayat] = useState<HasilPindai[]>([]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function selesai() {
    const el = ref.current;
    if (!el || !el.value) return;
    const mentah = el.value;
    const kode = s.awalan && mentah.startsWith(s.awalan) ? mentah.slice(s.awalan.length) : mentah;
    const w = waktu.current;
    const selisih = w.slice(1).map((t, i) => t - w[i]);
    const rata = selisih.length ? Math.round(selisih.reduce((a, b) => a + b, 0) / selisih.length) : 0;
    const valid = kode.length >= s.panjangMin;
    setRiwayat((r) => [{ kode, rata, cepat: selisih.length > 0 && rata <= s.jedaMaks, valid }, ...r].slice(0, 5));
    el.value = "";
    waktu.current = [];
    if (valid && s.bip) bip();
  }

  return (
    <div className="py-5">
      <label htmlFor="uji-pindai" className="text-sm font-medium text-app-text">
        Uji pindai
      </label>
      <p className="mb-2 text-sm text-app-muted">Klik kolom ini, lalu pindai sebuah barcode.</p>
      <input
        id="uji-pindai"
        ref={ref}
        autoComplete="off"
        placeholder="Menunggu pindaian..."
        onKeyDown={(e) => {
          if ((e.key === "Enter" && s.akhiran === "enter") || (e.key === "Tab" && s.akhiran === "tab")) {
            e.preventDefault();
            selesai();
            return;
          }
          if (e.key.length === 1) {
            waktu.current.push(performance.now());
            clearTimeout(timer.current);
            if (s.akhiran === "tidak") timer.current = setTimeout(selesai, 150);
          }
        }}
        className={inputCls}
      />
      <ul aria-live="polite" className="mt-3 space-y-1.5 text-sm">
        {riwayat.map((h, i) => (
          <li key={i} className="text-app-muted">
            <span className="font-mono text-app-text">{h.kode}</span>
            {" · "}
            {h.kode.length} karakter
            {" · "}
            {!h.valid
              ? `lebih pendek dari batas ${s.panjangMin}, tidak diterima`
              : h.cepat
                ? `terbaca seperti scanner (${h.rata} ms antar karakter)`
                : h.rata > 0
                  ? `terlalu lambat (${h.rata} ms), kemungkinan diketik manual`
                  : "diterima"}
          </li>
        ))}
        {riwayat.length === 0 && <li className="text-app-muted">Belum ada pindaian.</li>}
      </ul>
    </div>
  );
}

/* =====================================================================
 * Halaman
 * ===================================================================== */

type Dlg = { t: "form"; id?: string } | { t: "hapus"; id: string } | null;

export function PerangkatPrinterPage({ kirimJaringan }: PerangkatPrinterPageProps = {}) {
  const [data] = useState(muat);
  const [printer, setPrinter] = useState<Printer[]>(data.printer);
  const [scanner, setScanner] = useState<Scanner>(data.scanner);
  const [laci, setLaci] = useState<Laci>(data.laci);
  const [tab, setTab] = useState<"printer" | "scanner" | "laci">("printer");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [status, setStatus] = useState<Record<string, { s: Status; label?: string }>>({});
  const [pesan, setPesan] = useState<{ teks: string; galat?: boolean } | null>(null);
  const sambungan = useRef(new Map<string, Sambungan>());

  const dukung = useMemo<Record<Koneksi, boolean>>(() => {
    const n = nav();
    return { usb: !!n.usb, bluetooth: !!n.bluetooth, serial: !!n.serial, jaringan: true };
  }, []);
  const adaLangsung = dukung.usb || dukung.bluetooth || dukung.serial;
  const kameraDidukung = typeof window !== "undefined" && "BarcodeDetector" in window;

  useEffect(() => {
    try {
      localStorage.setItem(KUNCI, JSON.stringify({ printer, scanner, laci }));
    } catch {
      // penyimpanan tidak tersedia; abaikan
    }
  }, [printer, scanner, laci]);

  useEffect(() => {
    if (!pesan) return;
    const t = setTimeout(() => setPesan(null), 6000);
    return () => clearTimeout(t);
  }, [pesan]);

  const info = (teks: string, galat = false) => setPesan({ teks, galat });
  const setSt = (id: string, s: Status, label?: string) => setStatus((c) => ({ ...c, [id]: { s, label } }));

  /* ---- koneksi ---- */

  async function pastikan(p: Printer): Promise<Sambungan> {
    const ada = sambungan.current.get(p.id);
    if (ada) return ada;
    setSt(p.id, "proses");
    try {
      const s = await hubungkan(p, kirimJaringan);
      sambungan.current.set(p.id, s);
      setSt(p.id, "tersambung", s.label);
      return s;
    } catch (e) {
      setSt(p.id, "belum");
      throw e;
    }
  }

  async function sambungkan(p: Printer) {
    try {
      const s = await pastikan(p);
      info(`${p.nama} tersambung ke ${s.label}.`);
    } catch (e) {
      info(pesanGalat(e), true);
    }
  }

  async function putus(p: Printer) {
    const s = sambungan.current.get(p.id);
    sambungan.current.delete(p.id);
    setSt(p.id, "belum");
    try {
      await s?.putus();
    } catch {
      // sudah terputus; abaikan
    }
  }

  async function kirimData(p: Printer, bytes: Uint8Array[], berhasil: string) {
    try {
      const s = await pastikan(p);
      for (const b of bytes) await s.kirim(b);
      info(berhasil);
    } catch (e) {
      // Sambungan kemungkinan putus (kabel dicabut, printer mati). Buang agar bisa dihubungkan ulang.
      sambungan.current.delete(p.id);
      setSt(p.id, "belum");
      info(pesanGalat(e), true);
    }
  }

  const cetakTes = (p: Printer) =>
    kirimData(p, Array.from({ length: p.salinan }, () => bangunTes(p)), `Uji cetak dikirim ke ${p.nama}.`);

  const printerLaci = printer.find((p) => p.id === laci.printerId);
  const bukaLaci = () => printerLaci && kirimData(printerLaci, [bangunBukaLaci(laci)], "Perintah buka laci dikirim.");

  /* ---- data printer ---- */

  function simpanPrinter(p: Printer) {
    const lama = printer.find((x) => x.id === p.id);
    if (lama && (lama.koneksi !== p.koneksi || lama.ip !== p.ip || lama.port !== p.port || lama.baud !== p.baud)) void putus(p);
    setPrinter((c) => (lama ? c.map((x) => (x.id === p.id ? p : x)) : [...c, p]));
    setDlg(null);
    info(lama ? "Printer disimpan." : "Printer ditambahkan. Tekan Hubungkan untuk memilih perangkatnya.");
  }

  function hapusPrinter(id: string) {
    const p = printer.find((x) => x.id === id);
    if (p) void putus(p);
    setPrinter((c) => c.filter((x) => x.id !== id));
    setLaci((l) => (l.printerId === id ? { ...l, printerId: "" } : l));
    setDlg(null);
    info("Printer dihapus.");
  }

  const edit = dlg?.t === "form" && dlg.id ? printer.find((p) => p.id === dlg.id) ?? null : null;
  const hapusP = dlg?.t === "hapus" ? printer.find((p) => p.id === dlg.id) : undefined;

  const ubahScanner = <K extends keyof Scanner>(k: K, v: Scanner[K]) => setScanner((c) => ({ ...c, [k]: v }));
  const angka = (v: string) => (v === "" ? NaN : Number(v));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-app-text">Perangkat dan printer</h1>
          <p className="text-sm text-app-muted">
            Hubungkan printer struk, scanner barcode, dan laci kas.
          </p>
        </div>
        {tab === "printer" && (
          <button type="button" className={tombol} onClick={() => setDlg({ t: "form" })}>
            Tambah printer
          </button>
        )}
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex gap-4 border-b border-app-border text-sm">
        {(
          [
            ["printer", "Printer"],
            ["scanner", "Scanner"],
            ["laci", "Laci kas"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 font-medium transition-colors ${fokus} ${
              tab === id
                ? "border-app-primary text-app-text"
                : "border-transparent text-app-muted hover:text-app-text"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`min-h-6 text-sm ${pesan?.galat ? "text-red-600 dark:text-red-400" : "text-app-muted"}`}
      >
        {pesan?.teks}
      </p>

      {/* ===== Printer ===== */}
      {tab === "printer" && (
        <section role="tabpanel">
          {!adaLangsung && (
            <p className="mb-4 rounded-lg bg-app-text/5 p-3 text-sm text-app-text">
              Browser ini tidak bisa terhubung langsung ke printer lewat USB, Bluetooth, atau Serial. Pakai Chrome atau Edge lewat HTTPS, atau pilih koneksi Jaringan dengan layanan cetak lokal.
            </p>
          )}
          {adaLangsung && (
            <p className="mb-2 text-xs text-app-muted">
              Didukung browser ini:{" "}
              {(["usb", "bluetooth", "serial"] as const)
                .filter((k) => dukung[k])
                .map((k) => NAMA_KONEKSI[k])
                .join(", ")}
              . Pemasangan perangkat harus diulang setelah halaman dimuat ulang.
            </p>
          )}
          <ul className="divide-y divide-app-border">
            {printer.map((p) => {
              const st = status[p.id]?.s ?? "belum";
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <div>
                    <p className="text-sm font-medium text-app-text">{p.nama}</p>
                    <p className="text-sm text-app-muted">
                      {NAMA_FUNGSI[p.fungsi]} · {NAMA_KONEKSI[p.koneksi]}
                      {p.koneksi === "jaringan" && ` ${p.ip}:${p.port}`} · {p.kertas} mm
                    </p>
                    <p className="text-sm text-app-muted">
                      {st === "tersambung" ? `Tersambung: ${status[p.id]?.label}` : st === "proses" ? "Menghubungkan..." : "Belum tersambung"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-x-3 gap-y-1">
                    {st === "tersambung" ? (
                      <button type="button" className={tautan} onClick={() => putus(p)}>
                        Putuskan
                      </button>
                    ) : (
                      <button type="button" className={tautan} disabled={st === "proses"} onClick={() => sambungkan(p)}>
                        {p.koneksi === "jaringan" ? "Uji koneksi" : "Hubungkan"}
                      </button>
                    )}
                    <button type="button" className={tautan} disabled={st === "proses"} onClick={() => cetakTes(p)}>
                      Cetak tes
                    </button>
                    <button type="button" className={tautan} onClick={() => setDlg({ t: "form", id: p.id })}>
                      Ubah
                    </button>
                    <button type="button" className={tautan} onClick={() => setDlg({ t: "hapus", id: p.id })}>
                      Hapus
                    </button>
                  </div>
                </li>
              );
            })}
            {printer.length === 0 && (
              <li className="py-10 text-center text-sm text-app-muted">Belum ada printer. Tambahkan printer pertama Anda.</li>
            )}
          </ul>
        </section>
      )}

      {/* ===== Scanner ===== */}
      {tab === "scanner" && (
        <section role="tabpanel">
          <p className="pb-3 text-sm text-app-muted">
            Scanner USB umumnya bekerja seperti keyboard, jadi tidak perlu dipasangkan. Cukup colok, lalu samakan pengaturan di bawah dengan scanner Anda.
          </p>
          <Baris label="Akhiran kode" bantuan="Tombol yang dikirim scanner setelah membaca barcode." htmlFor="sc-akhiran">
            <select id="sc-akhiran" value={scanner.akhiran} onChange={(e) => ubahScanner("akhiran", e.target.value as Scanner["akhiran"])} className={inputCls}>
              <option value="enter">Enter</option>
              <option value="tab">Tab</option>
              <option value="tidak">Tidak ada</option>
            </select>
          </Baris>
          <Baris label="Awalan yang dibuang" bantuan="Karakter di depan kode yang ditambahkan scanner. Kosongkan jika tidak ada." htmlFor="sc-awalan">
            <input id="sc-awalan" value={scanner.awalan} onChange={(e) => ubahScanner("awalan", e.target.value)} className={inputCls} />
          </Baris>
          <Baris label="Panjang kode minimal" bantuan="Kode yang lebih pendek ditolak." htmlFor="sc-min">
            <input
              id="sc-min"
              type="number"
              min={1}
              value={Number.isNaN(scanner.panjangMin) ? "" : scanner.panjangMin}
              onChange={(e) => ubahScanner("panjangMin", angka(e.target.value))}
              className={inputCls}
            />
          </Baris>
          <Baris label="Jeda maksimal antar karakter" bantuan="Input yang lebih lambat dianggap ketikan manual, bukan scanner." htmlFor="sc-jeda">
            <div className="relative">
              <input
                id="sc-jeda"
                type="number"
                min={10}
                value={Number.isNaN(scanner.jedaMaks) ? "" : scanner.jedaMaks}
                onChange={(e) => ubahScanner("jedaMaks", angka(e.target.value))}
                className={`${inputCls} pr-10`}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-app-muted">ms</span>
            </div>
          </Baris>
          <Baris label="Bunyi bip saat berhasil" htmlFor="sc-bip">
            <Saklar id="sc-bip" nilai={scanner.bip} onChange={(v) => ubahScanner("bip", v)} />
          </Baris>
          <Baris
            label="Scanner kamera"
            bantuan={kameraDidukung ? "Gunakan kamera perangkat untuk membaca barcode." : "Browser ini belum mendukung pembacaan barcode lewat kamera."}
            htmlFor="sc-kamera"
          >
            <Saklar id="sc-kamera" nilai={scanner.kamera && kameraDidukung} onChange={(v) => kameraDidukung && ubahScanner("kamera", v)} />
          </Baris>
          <UjiPindai s={scanner} />
        </section>
      )}

      {/* ===== Laci kas ===== */}
      {tab === "laci" && (
        <section role="tabpanel">
          <p className="pb-3 text-sm text-app-muted">
            Laci kas terhubung ke port RJ11 di printer struk dan dibuka lewat perintah dari printer itu. Pembukaan otomatis saat bayar tunai diatur di Preferensi sistem.
          </p>
          <Baris label="Printer pemicu" bantuan="Printer tempat kabel laci terpasang." htmlFor="lc-printer">
            <select id="lc-printer" value={laci.printerId} onChange={(e) => setLaci((l) => ({ ...l, printerId: e.target.value }))} className={inputCls}>
              <option value="">Tidak ada laci</option>
              {printer.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
          </Baris>
          <Baris label="Pin laci" bantuan="Coba pin lain jika laci tidak terbuka." htmlFor="lc-pin">
            <select id="lc-pin" value={laci.pin} onChange={(e) => setLaci((l) => ({ ...l, pin: e.target.value as Laci["pin"] }))} className={inputCls}>
              <option value="2">Pin 2 (umum)</option>
              <option value="5">Pin 5</option>
            </select>
          </Baris>
          <Baris label="Durasi pulsa" bantuan="Perpanjang jika solenoid laci lemah." htmlFor="lc-durasi">
            <select id="lc-durasi" value={laci.durasi} onChange={(e) => setLaci((l) => ({ ...l, durasi: Number(e.target.value) }))} className={inputCls}>
              <option value={100}>Standar (100 ms)</option>
              <option value={200}>Panjang (200 ms)</option>
              <option value={400}>Sangat panjang (400 ms)</option>
            </select>
          </Baris>
          <div className="py-5">
            <button type="button" className={tombol} disabled={!printerLaci} onClick={bukaLaci}>
              Buka laci sekarang
            </button>
            {!printerLaci && <p className="mt-2 text-sm text-app-muted">Pilih printer pemicu dulu.</p>}
          </div>
        </section>
      )}

      {/* ===== Dialog ===== */}
      {dlg?.t === "form" && (
        <Dialog judul={edit ? "Ubah printer" : "Tambah printer"} onClose={() => setDlg(null)}>
          <FormPrinter awal={edit} printer={printer} dukung={dukung} onSimpan={simpanPrinter} onClose={() => setDlg(null)} />
        </Dialog>
      )}
      {hapusP && (
        <Dialog judul={`Hapus ${hapusP.nama}?`} onClose={() => setDlg(null)}>
          <p className="text-sm text-app-muted">Printer akan diputus dan dihapus dari daftar. Anda bisa menambahkannya lagi nanti.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={tombolPolos} onClick={() => setDlg(null)}>
              Batal
            </button>
            <button type="button" className={tombol} onClick={() => hapusPrinter(hapusP.id)}>
              Hapus
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}