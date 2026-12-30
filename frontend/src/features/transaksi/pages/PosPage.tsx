import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  Banknote,
  BookOpen,
  ChevronDown,
  Delete as BackspaceIcon,
  ImagePlus,
  Keyboard,
  Maximize2,
  Minus,
  Plus,
  QrCode,
  ScanLine,
  Search,
  ShoppingBag,
  Smartphone,
  Star,
  X,
} from "lucide-react";
import {
  Alert,
  Button,
  ConfirmDialog,
  Empty,
  IconButton,
  Input,
  ListRow,
  Skeleton,
  Stack,
} from "@/components/ui";
import { Drawer } from "@/components/ui/Drawer";
import { Modal } from "@/components/ui/Modal";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { ScannerDrawer } from "@/features/transaksi/components/scanner/ScannerDrawer";
import { RemoteScannerModal } from "@/features/transaksi/components/scanner/RemoteScannerModal";
import { apiFetch } from "@/lib/api-client";
import { ProductGrid } from "@/features/transaksi/components/catalog/ProductGrid";
import { ProductList } from "@/features/transaksi/components/catalog/ProductList";
import {
  POS_PREFS_EVENT,
  readPosPreferences,
  type PosPreferences,
} from "@/features/preferensi/preferences.types";
import { useCartStore } from "@/stores/cart.store";
import { daftarSatuanJual } from "@/features/produk/utils";
import {
  PRODUK_BERUBAH_EVENT,
  ambilKatalogPos,
  cariKandidatBarcode as cariKandidatBarcodeKatalog,
  validasiKeranjang,
  type HasilValidasiKeranjang,
} from "@/features/produk/service";
import {
  CustomerFormModal,
  CustomerSelector,
  pelangganApi,
  type PelangganRow,
} from "@/features/pelanggan";
import { transaksiApi } from "@/features/transaksi/api";
import { StrukDigitalModal } from "@/features/transaksi/components/StrukDigitalModal";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { qrisApi, type PaymentSettingsConfig } from "@/features/qris";
import { formatAngka, formatRupiah } from "@/lib/format";
import { validasiQrisStatisAsli, decodeQrisFromImage, qrisDenganNominal } from "@/lib/qris";
import { subscribeProduk, subscribeTransaksi } from "@/lib/realtime";
import { playPosSound } from "@/stores/sound.store";
import { normalisasiBarcode } from "@/lib/barcode";
import { useToast } from "@/hooks/useToast";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { enqueueOfflineOperation } from "@/offline/queue";
import { forceSync } from "@/offline/sync";
import { cn } from "@/lib/cn";
import type { TransaksiDTO } from "@/features/transaksi/types";
import type { Produk, SatuanJual } from "@/types";

interface AnggotaOption {
  id: string;
  nama: string;
}

/** Ambil daftar anggota (keluarga/orang yang boleh mengambil) dari data pelanggan. */
function getAnggota(pelanggan: PelangganRow | undefined): AnggotaOption[] {
  const raw = (pelanggan as unknown as { anggota?: unknown } | undefined)?.anggota;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((a): AnggotaOption[] => {
    if (typeof a === "string") return a ? [{ id: a, nama: a }] : [];
    const o = a as { id?: string; nama?: string } | null;
    return o?.id && o?.nama ? [{ id: o.id, nama: o.nama }] : [];
  });
}

const FAVORIT_STORAGE_KEY = "kasirku_pos_favorit";

const NOMINAL_CEPAT = [5000, 10000, 20000, 50000] as const;
const KEYPAD_ATAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

const METODE_OPTIONS = [
  { value: "TUNAI", label: "Tunai", icon: Banknote },
  { value: "QRIS", label: "QRIS", icon: QrCode },
  { value: "KASBON", label: "Kasbon", icon: BookOpen },
] as const;

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition-colors",
        "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none",
        active
          ? "border-app-text bg-app-text font-medium text-app-surface shadow-sm"
          : "border-app-border text-app-muted hover:bg-app-subtle hover:text-app-text"
      )}
    >
      {children}
    </button>
  );
}

/* ---------- Pop up QRIS kasir dengan item (mobile: Drawer, desktop: Modal) ---------- */

const EXPIRY_SECONDS = 15 * 60;
const MAX_PROOF_MB = 5;

interface QrMatrix {
  size: number;
  path: string;
}

function buildQrMatrix(payload: string): QrMatrix {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const { size, data } = qr.modules;
  let path = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
  return { size, path };
}

const formatTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}

/** true bila lebar layar >= breakpoint (default 768px, sama dengan `md`). */
function useIsDesktop(minWidth = 768) {
  const query = `(min-width: ${minWidth}px)`;
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * Di desktop, ukur sisa tinggi layar dari posisi elemen sampai dasar viewport
 * (dikurangi padding ancestor) supaya halaman tidak ikut menggulir.
 * Mengembalikan null di bawah breakpoint, sehingga layout mobile tidak berubah.
 */
function useFillViewport(minWidth = 1024) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  // Jarak dari tepi atas area gulir ke elemen ini (= tinggi header aplikasi); dipakai untuk offset sticky di mobile.
  const [stickyTop, setStickyTop] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mql = window.matchMedia(`(min-width: ${minWidth}px)`);

    const measure = () => {
      let scroller: HTMLElement | null = null;
      let bottom = 0;
      let padTop = 0;
      let p = el.parentElement;
      while (p && p !== document.documentElement) {
        const cs = getComputedStyle(p);
        bottom += parseFloat(cs.paddingBottom) || 0;
        padTop += parseFloat(cs.paddingTop) || 0;
        if (!scroller && (cs.overflowY === "auto" || cs.overflowY === "scroll")) {
          scroller = p;
          break;
        }
        p = p.parentElement;
      }
      const scrollTop = scroller ? scroller.scrollTop : window.scrollY;
      const top = el.getBoundingClientRect().top + scrollTop;
      const scrollerTop = scroller ? scroller.getBoundingClientRect().top : 0;
      setStickyTop(Math.max(0, Math.round(top - scrollerTop - padTop)));

      if (!mql.matches) {
        setHeight(null);
        return;
      }
      const h = Math.floor(window.innerHeight - top - bottom);
      setHeight(h > 320 ? h : null);
    };

    measure();
    const raf = requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    mql.addEventListener("change", measure);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("resize", measure);
      mql.removeEventListener("change", measure);
    };
  }, [minWidth]);

  return { ref, height, stickyTop };
}

function QrSvg({
  qr,
  className,
  label = "Kode QRIS",
}: {
  qr: QrMatrix;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
      className={cn("aspect-square w-full rounded-xl bg-white", className)}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

interface QrisPosPopupProps {
  transaksiId: string | null;
  paymentId?: string | null;
  nominal: number;
  merchantName?: string;
  staticQrisUrl?: string;
  onClose: () => void;
  onPaid?: () => void;
}

/**
 * Panel "QRIS" kasir (transaksi dengan item) setelah checkout: QR ber-nominal tetap, status masa berlaku,
 * tombol perbesar, tambah bukti transaksi, serta Ubah / Simpan.
 */
function QrisPosPopup({
  transaksiId,
  paymentId,
  nominal,
  merchantName,
  staticQrisUrl,
  onClose,
  onPaid,
}: QrisPosPopupProps) {
  const toast = useToast();
  const [seconds, setSeconds] = useState(EXPIRY_SECONDS);
  const [qr, setQr] = useState<QrMatrix | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [status, setStatus] = useState<TransaksiDTO["paymentStatus"]>("PENDING");
  const [total, setTotal] = useState(nominal);
  const [zoom, setZoom] = useState(false);
  const [proof, setProof] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const isDesktop = useIsDesktop();
  const paidRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Reset state setiap transaksi baru dibuka.
  useEffect(() => {
    if (!transaksiId) return;
    paidRef.current = false;
    setStatus("PENDING");
    setTotal(nominal);
    setProof(null);
    setZoom(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transaksiId]);

  // Bangun QR dinamis dari QRIS statis toko.
  useEffect(() => {
    if (!transaksiId) return;
    let cancelled = false;
    setQr(null);
    setQrError(null);
    (async () => {
      try {
        if (!staticQrisUrl) {
          throw new Error("QRIS statis belum diunggah. Atur di Pengaturan Pembayaran.");
        }
        const payload = await decodeQrisFromImage(staticQrisUrl);
        const original = validasiQrisStatisAsli(payload);
        const dynamic = qrisDenganNominal(original, nominal);
        if (!cancelled) setQr(buildQrMatrix(dynamic));
      } catch (e) {
        if (!cancelled) setQrError(e instanceof Error ? e.message : "Gagal membuat QRIS");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [transaksiId, nominal, merchantName, staticQrisUrl]);

  // Countdown masa berlaku.
  useEffect(() => {
    if (!transaksiId) return;
    setSeconds(EXPIRY_SECONDS);
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [transaksiId]);

  const cek = useCallback(async () => {
    if (!transaksiId) return;
    try {
      const trx = await transaksiApi.cekQris(transaksiId);
      setStatus(trx.paymentStatus);
      setTotal(trx.total);
      if (trx.paymentStatus === "PAID" && !paidRef.current) {
        paidRef.current = true;
        playPosSound("payment");
        toast.success(`Pembayaran QRIS ${trx.kode} diterima`);
        onPaid?.();
      }
    } catch {
      // Diam: polling berikutnya mencoba lagi.
    }
  }, [transaksiId, toast, onPaid]);

  // Polling saat QR terbuka + realtime bila tersedia.
  useEffect(() => {
    if (!transaksiId) return;
    const timer = setInterval(cek, 10_000);
    const unsubscribe = subscribeTransaksi((event) => {
      if (event.id !== transaksiId) return;
      setStatus(event.status as TransaksiDTO["paymentStatus"]);
      if (event.status === "PAID" && !paidRef.current) {
        paidRef.current = true;
        playPosSound("payment");
        toast.success(`Pembayaran QRIS ${event.kode ?? ""} diterima`);
        onPaid?.();
      }
    });
    return () => {
      clearInterval(timer);
      unsubscribe?.();
    };
  }, [transaksiId, cek, toast, onPaid]);

  const handlePickProof = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Bukti transaksi harus berupa gambar.");
      return;
    }
    if (file.size > MAX_PROOF_MB * 1024 * 1024) {
      toast.error(`Ukuran gambar maksimal ${MAX_PROOF_MB} MB.`);
      return;
    }
    setProof(file);
  };

  const handleSimpan = async () => {
    if (!proof || !paymentId) return;
    setSaving(true);
    try {
      await qrisApi.uploadProof(paymentId, {
        filename: proof.name,
        contentType: proof.type,
        base64: await readAsBase64(proof),
      });
      toast.success("Bukti transaksi tersimpan, menunggu verifikasi.");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan bukti transaksi.");
    } finally {
      setSaving(false);
    }
  };

  const open = Boolean(transaksiId);
  const expired = seconds === 0;
  const paid = status === "PAID";
  const statusText = paid
    ? "Pembayaran diterima"
    : expired
      ? "Sesi berakhir"
      : `Sesi ${formatTime(seconds)}`;
  const good = paid || !expired;
  const name = merchantName?.trim();

  const content = (
    <div
      className={cn(
        "flex flex-col items-center gap-5 text-center",
        isDesktop ? "pt-0" : "pt-4"
      )}
    >
      <div>
        <p className="text-sm text-app-muted">Nominal yang dimasukkan di aplikasi pembayaran</p>
        <p className="mt-1 flex items-baseline justify-center gap-1.5 tabular-nums text-app-text">
          <span className="text-xl font-normal text-app-muted">Rp</span>
          <span className="text-[40px] font-semibold leading-none tracking-tight sm:text-5xl">
            {formatAngka(total || nominal)}
          </span>
        </p>
      </div>

      <div className="flex w-full flex-col items-center gap-3">
        {name ? <p className="text-base text-app-text">{name}</p> : null}

        {qr ? (
          <QrSvg
            qr={qr}
            className={cn(
              "max-w-[300px] transition-opacity",
              (expired || paid) && "opacity-20"
            )}
          />
        ) : qrError ? (
          <p className="py-10 text-center text-sm text-danger">{qrError}</p>
        ) : (
          <Skeleton className="aspect-square w-full max-w-[300px] rounded-xl" />
        )}
      </div>

      {/* Status + perbesar */}
      <div className="flex items-center justify-center gap-2">
        <span
          role="status"
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium tabular-nums",
            good ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          )}
        >
          <span aria-hidden className="h-2 w-2 rounded-full bg-current" />
          {statusText}
        </span>
        <Button
          variant="secondary"
          disabled={!qr}
          leftIcon={<Maximize2 className="h-4 w-4" />}
          onClick={() => setZoom(true)}
          className="px-4"
        >
          Perbesar
        </Button>
      </div>

      {/* Bukti transaksi */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handlePickProof(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={!paymentId || paid || expired}
        onClick={() => fileRef.current?.click()}
        className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-app-muted text-sm text-app-text transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
      >
        <ImagePlus className="h-5 w-5 shrink-0" aria-hidden />
        <span className="truncate">
          {proof ? proof.name : "Tambah bukti transaksi"}
        </span>
      </button>

      {/* Aksi */}
      <div className="grid w-full grid-cols-[1fr_1.6fr] gap-3">
        <Button
          variant="outline"
          size="lg"
          disabled={saving}
          onClick={onClose}
          className="h-12 rounded-2xl"
        >
          Ubah
        </Button>
        <Button
          variant={proof ? "primary" : "secondary"}
          size="lg"
          loading={saving}
          disabled={!proof || !paymentId}
          onClick={handleSimpan}
          className="h-12 rounded-2xl"
        >
          Simpan
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {isDesktop ? (
        <Modal
          open={open}
          onClose={onClose}
          title="QRIS"
          size="md"
          className="bg-app-bg"
        >
          {content}
        </Modal>
      ) : (
        <Drawer open={open} onClose={onClose} title="QRIS" panelClassName="bg-app-bg">
          {content}
        </Drawer>
      )}

      {/* QR diperbesar */}
      {zoom &&
        qr &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QRIS diperbesar"
            onClick={() => setZoom(false)}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-black/80 p-5"
          >
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => setZoom(false)}
              className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="text-3xl font-semibold tabular-nums text-white">
              Rp {formatAngka(total || nominal)}
            </p>
            <QrSvg qr={qr} className="max-w-[min(90vw,70vh)]" />
            {name ? <p className="text-sm text-white/80">{name}</p> : null}
          </div>,
          document.body
        )}
    </>
  );
}

interface OpsiSatuan {
  produk: Produk;
  satuan: SatuanJual;
}

/** Modal pilih satuan jual untuk produk multi-satuan atau barcode ganda. */
function PilihSatuanModal({
  open,
  opsi,
  onClose,
  onConfirm,
}: {
  open: boolean;
  opsi: OpsiSatuan[];
  onClose: () => void;
  onConfirm: (opsi: OpsiSatuan, qty: number) => void;
}) {
  const [dipilih, setDipilih] = useState(0);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open) return;
    setDipilih(0);
    setQty(1);
  }, [open, opsi]);

  if (opsi.length === 0) return null;
  const aktif = opsi[Math.min(dipilih, opsi.length - 1)] ?? opsi[0];
  const baseNama =
    daftarSatuanJual(aktif.produk).find((s) => s.isDasar)?.nama ??
    aktif.produk.satuan ??
    "pcs";
  const total = aktif.satuan.hargaJual * qty;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pilih Satuan"
      description={aktif.produk.nama}
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-app-muted">Total</p>
            <p className="text-lg font-semibold tabular-nums text-app-text">
              {formatRupiah(total)}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button onClick={() => onConfirm(aktif, qty)}>
              Tambah ke keranjang
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1.5" role="radiogroup" aria-label="Pilih satuan jual">
          {opsi.map((o, idx) => {
            const checked = idx === dipilih;
            const labelProduk =
              opsi.some((x) => x.produk.id !== o.produk.id) ? o.produk.nama : null;
            return (
              <label
                key={`${o.produk.id}-${o.satuan.id || "dasar"}`}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5",
                  checked
                    ? "border-app-primary bg-app-subtle/60"
                    : "border-app-border hover:bg-app-subtle/40"
                )}
              >
                <input
                  type="radio"
                  name="pilih-satuan"
                  checked={checked}
                  onChange={() => setDipilih(idx)}
                  className="h-4 w-4 shrink-0 accent-app-primary"
                />
                <span className="min-w-0 flex-1">
                  {labelProduk && (
                    <span className="block truncate text-xs text-app-muted">
                      {labelProduk}
                    </span>
                  )}
                  <span className="block text-sm font-medium text-app-text">
                    {o.satuan.nama}
                  </span>
                  <span className="block text-xs text-app-muted">
                    Isi {o.satuan.faktorKonversi} {baseNama}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-app-text">
                  {formatRupiah(o.satuan.hargaJual)}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-app-border px-3 py-2.5">
          <span className="text-sm text-app-text">Jumlah jual</span>
          <div className="flex items-center gap-2">
            <IconButton
              size="sm"
              label="Kurangi jumlah"
              icon={<Minus className="h-3.5 w-3.5" />}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
            />
            <span className="w-8 text-center text-sm font-medium tabular-nums text-app-text">
              {qty}
            </span>
            <IconButton
              size="sm"
              label="Tambah jumlah"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setQty((q) => q + 1)}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function PosPage() {
  const toast = useToast();
  const online = useOnlineStatus();
  const [offlineMode, setOfflineMode] = useState(false);
  const [syncProgress, setSyncProgress] = useState({
    isSyncing: false,
    processed: 0,
    total: 0,
    status: "idle" as "idle" | "syncing" | "completed" | "error",
  });
  const { ref: rootRef, height: rootHeight, stickyTop } = useFillViewport();

  const {
    items,
    metode,
    pelangganId,
    diskon,
    addItem,
    updateQty,
    removeItem,
    setItems,
    setMetode,
    setPelangganId,
    clear,
  } = useCartStore();

  const user = useAuthStore((s) => s.user);
  const canCreatePelanggan = hasPermission(user, PERMISSIONS.pelangganCreate);

  const [prefs, setPrefs] = useState<PosPreferences>(readPosPreferences);
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [pelangganList, setPelangganList] = useState<PelangganRow[]>([]);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [qrisConfig, setQrisConfig] = useState<PaymentSettingsConfig | null>(null);

  const [search, setSearch] = useState("");
  const [kategoriAktif, setKategoriAktif] = useState<string>("SEMUA");
  const [favoritIds, setFavoritIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORIT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [scannerOpen, setScannerOpen] = useState(false);
  const [initialScanCode, setInitialScanCode] = useState<string | undefined>();
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [remoteSessionCode, setRemoteSessionCode] = useState<string | null>(null);
  const [remoteExpiresAt, setRemoteExpiresAt] = useState<string | null>(null);
  const [remoteCreating, setRemoteCreating] = useState(false);
  const [remoteScanCount, setRemoteScanCount] = useState(0);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [anggotaId, setAnggotaId] = useState("");
  const [bayarInput, setBayarInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [qrisAktif, setQrisAktif] = useState<{
    transaksiId: string;
    paymentId?: string;
    nominal: number;
  } | null>(null);
  const [pilihanSatuan, setPilihanSatuan] = useState<OpsiSatuan[] | null>(null);
  const [strukTransaksi, setStrukTransaksi] = useState<TransaksiDTO | null>(null);
  const sumberPilihan = useRef<"scan" | "product">("product");
  const [validasiKeranjangHasil, setValidasiKeranjangHasil] =
    useState<HasilValidasiKeranjang | null>(null);

  const kategoriRef = useRef<HTMLDivElement>(null);
  const clientRefRef = useRef<string | null>(null);

  const reloadProduk = useCallback(async () => {
    try {
      setProdukList(await ambilKatalogPos());
    } catch {
      // abaikan error refresh latar belakang
    }
  }, []);

  const reloadPelanggan = useCallback(async () => {
    try {
      setPelangganList(await pelangganApi.list());
    } catch {
      // abaikan error refresh latar belakang
    }
  }, []);

  // Pengaturan QRIS statis toko, dipakai drawer untuk membuat QR dinamis.
  const reloadQrisConfig = useCallback(async () => {
    try {
      setQrisConfig(await qrisApi.getPaymentSettings());
    } catch {
      // abaikan: drawer akan menampilkan pesan bila QRIS statis tidak ada
    }
  }, []);

  useEffect(() => {
    let active = true;
    reloadQrisConfig();
    async function loadData() {
      try {
        const [prods, pelRes] = await Promise.all([
          ambilKatalogPos().catch(() => []),
          pelangganApi.list().catch(() => []),
        ]);
        if (!active) return;
        setProdukList(prods);
        setPelangganList(pelRes);
      } catch {
        if (active) toast.error("Gagal memuat data produk.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();

    const onFocus = () => {
      reloadProduk();
      reloadPelanggan();
      reloadQrisConfig();
      setPrefs(readPosPreferences());
    };
    const onPrefsUpdate = (e: Event) => {
      const detail = (e as CustomEvent<PosPreferences>).detail;
      setPrefs(detail ?? readPosPreferences());
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener(POS_PREFS_EVENT, onPrefsUpdate);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(POS_PREFS_EVENT, onPrefsUpdate);
    };
  }, [toast, reloadProduk, reloadPelanggan, reloadQrisConfig]);

  // Sinkronkan katalog POS: perubahan dari perangkat lain (SSE), tab lain (event lokal),
  // dan polling berkala sebagai cadangan bila SSE putus.
  useEffect(() => {
    const onChange = () => {
      void reloadProduk();
    };
    window.addEventListener(PRODUK_BERUBAH_EVENT, onChange);
    const unsubscribe = subscribeProduk(onChange);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadProduk();
    }, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void reloadProduk();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(PRODUK_BERUBAH_EVENT, onChange);
      unsubscribe?.();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reloadProduk]);

  // Setiap perubahan isi keranjang memulai percobaan transaksi baru (kunci idempotensi baru).
  useEffect(() => {
    clientRefRef.current = null;
  }, [items, diskon, metode, pelangganId]);

  // Gulirkan chip kategori aktif ke tengah agar selalu terlihat.
  useEffect(() => {
    kategoriRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [kategoriAktif]);

  const ketikDigit = useCallback((d: string) => {
    playPosSound("keypad");
    setBayarInput((prev) => {
      const next = (prev + d).replace(/\D/g, "").replace(/^0+/, "");
      return next.length > 10 ? prev : next;
    });
  }, []);

  const hapusDigit = useCallback(() => {
    playPosSound("keypad");
    setBayarInput((prev) => prev.slice(0, -1));
  }, []);

  const hapusSemua = useCallback(() => {
    playPosSound("keypad");
    setBayarInput("");
  }, []);

  // Keyboard fisik untuk keypad tunai: angka, Backspace, Delete (hapus semua).
  // Diabaikan saat mengetik di kolom input, atau saat keranjang mobile tertutup.
  useEffect(() => {
    if (metode !== "TUNAI" || items.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) {
        return;
      }
      const desktop = window.matchMedia("(min-width: 1024px)").matches;
      if (!desktop && !mobileCartOpen) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        ketikDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        hapusDigit();
      } else if (e.key === "Delete") {
        e.preventDefault();
        hapusSemua();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [metode, items.length, mobileCartOpen, ketikDigit, hapusDigit, hapusSemua]);

  const toggleFavorit = (id: string) => {
    setFavoritIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAVORIT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const handleCustomerSaved = (pelanggan: PelangganRow) => {
    setPelangganList((prev) => {
      const next = prev.some((p) => p.id === pelanggan.id)
        ? prev.map((p) => (p.id === pelanggan.id ? pelanggan : p))
        : [...prev, pelanggan];
      return [...next].sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    });
    setPelangganId(pelanggan.id);
    setCustomerModalOpen(false);
  };

  const handleSelectExistingCustomer = (pelanggan: PelangganRow) => {
    setPelangganList((prev) =>
      prev.some((p) => p.id === pelanggan.id)
        ? prev
        : [...prev, pelanggan].sort((a, b) => a.nama.localeCompare(b.nama, "id"))
    );
    setPelangganId(pelanggan.id);
    setCustomerModalOpen(false);
  };

  const pelangganAktif = useMemo(
    () => pelangganList.find((p) => p.id === pelangganId),
    [pelangganList, pelangganId]
  );
  const anggotaList = useMemo(() => getAnggota(pelangganAktif), [pelangganAktif]);

  // Ganti pelanggan -> pilihan pengambil direset.
  useEffect(() => {
    setAnggotaId("");
  }, [pelangganId]);

  // Sinkronkan status offline mode dengan useOnlineStatus
  useEffect(() => {
    const newOfflineMode = !online;
    setOfflineMode(newOfflineMode);
  }, [online, setOfflineMode]);

  const kategoriList = useMemo(() => {
    const set = new Set<string>();
    for (const p of produkList) {
      if (p.kategori) set.add(p.kategori);
    }
    return Array.from(set).sort();
  }, [produkList]);

  // Jumlah produk untuk chip "Semua" (aturan filter sama dengan filteredProduk tanpa pencarian).
  const totalProduk = useMemo(
    () =>
      produkList.filter(
        (p) => p.aktif !== false && (prefs.showOutOfStockProducts || p.stok > 0)
      ).length,
    [produkList, prefs.showOutOfStockProducts]
  );

  const filteredProduk = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hasil = produkList.filter((p) => {
      if (p.aktif === false) return false;
      if (!prefs.showOutOfStockProducts && p.stok <= 0) return false;
      if (kategoriAktif === "FAVORIT" && !favoritIds.includes(p.id)) return false;
      if (
        kategoriAktif !== "SEMUA" &&
        kategoriAktif !== "FAVORIT" &&
        p.kategori !== kategoriAktif
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.kategori?.toLowerCase().includes(q) ?? false) ||
        (p.barcode?.toLowerCase().includes(q) ?? false)
      );
    });
    // Barang yang stoknya habis diurutkan paling bawah; urutan lain tetap (sort stabil).
    return hasil.sort((a, b) => Number(a.stok <= 0) - Number(b.stok <= 0));
  }, [produkList, search, kategoriAktif, favoritIds, prefs.showOutOfStockProducts]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      map[item.produk.id] = (map[item.produk.id] ?? 0) + item.qty;
    }
    return map;
  }, [items]);

  const subtotal = useMemo(
    () => items.reduce((acc, item) => acc + item.hargaSatuan * item.qty, 0),
    [items]
  );
  const total = Math.max(0, subtotal - diskon);
  const nominalBayar = Number(bayarInput.replace(/\D/g, "")) || 0;
  const kembalian = Math.max(0, nominalBayar - total);
  const totalQty = useMemo(() => items.reduce((acc, i) => acc + i.qty, 0), [items]);

  const bayarDisabled =
    items.length === 0 ||
    (metode === "QRIS" && !online) ||
    (metode === "KASBON" && !pelangganId) ||
    (metode === "TUNAI" && nominalBayar < total);

  const bayarHint =
    items.length === 0
      ? null
      : metode === "QRIS" && !online
        ? "QRIS butuh koneksi internet."
        : metode === "KASBON" && !pelangganId
          ? "Pilih pelanggan di atas untuk kasbon."
          : metode === "TUNAI" && nominalBayar < total
            ? nominalBayar === 0
              ? "Masukkan nominal uang diterima."
              : `Uang diterima kurang ${formatRupiah(total - nominalBayar)}.`
            : null;

  const tambahKeKeranjang = (
    produk: Produk, satuan: SatuanJual, qty = 1, sumber: "scan" | "product" = "product"
  ): boolean => {
    if (produk.stok <= 0) {
      playPosSound("warning");
      toast.error(`Stok "${produk.nama}" habis.`);
      return false;
    }
    const terpakai = items
      .filter((i) => i.produk.id === produk.id)
      .reduce((acc, i) => acc + i.qty * i.faktorKonversi, 0);
    const butuh = qty * satuan.faktorKonversi;
    if (terpakai + butuh > produk.stok) {
      const sisa = Math.max(0, produk.stok - terpakai);
      playPosSound("warning");
      toast.error(
        `Stok "${produk.nama}" tidak mencukupi. Tersisa ${sisa} ${produk.satuan || "pcs"}.`
      );
      return false;
    }
    addItem(
      produk,
      {
        id: satuan.id || undefined,
        nama: satuan.nama,
        faktorKonversi: satuan.faktorKonversi,
        hargaJual: satuan.hargaJual,
      },
      qty
    );
    playPosSound(sumber);
    return true;
  };

  const handleSelectProduct = (p: Produk, sumber: "scan" | "product" = "product") => {
    if (p.stok <= 0) {
      playPosSound("warning");
      toast.error(`Stok "${p.nama}" habis.`);
      return;
    }
    const units = daftarSatuanJual(p);
    if (units.length > 1) {
      sumberPilihan.current = sumber;
      setPilihanSatuan(units.map((satuan) => ({ produk: p, satuan })));
      return;
    }
    tambahKeKeranjang(p, units[0], 1, sumber);
  };

  const handleScanCode = (rawCode: string) => {
    const candidates = cariKandidatBarcodeKatalog(produkList, rawCode);
    if (candidates.length === 0) {
      playPosSound("warning");
      const extracted = normalisasiBarcode(rawCode);
      setInitialScanCode(extracted);
      setScannerOpen(true);
      return;
    }
    if (candidates.length > 1) {
      sumberPilihan.current = "scan";
      setPilihanSatuan(candidates);
      setSearch("");
      return;
    }
    const found = candidates[0];
    setSearch("");
    if (tambahKeKeranjang(found.produk, found.satuan, 1, "scan")) {
      toast.success(`${found.produk.nama} (${found.satuan.nama}) ditambahkan.`);
    }
  };

  const scanHandler = useRef(handleScanCode);
  scanHandler.current = handleScanCode;
  useEffect(() => {
    if (!search.trim() || !cariKandidatBarcodeKatalog(produkList, search).length) return;
    const timer = window.setTimeout(() => scanHandler.current(search), 180);
    return () => window.clearTimeout(timer);
  }, [search, produkList]);

  const createRemoteSession = async () => {
    if (remoteCreating) return;
    setRemoteCreating(true);
    try {
      const res = await apiFetch<{ code: string; expiresAt: string }>("/scan-session", {
        method: "POST",
      });
      setRemoteSessionCode(res.code);
      setRemoteExpiresAt(res.expiresAt);
      setRemoteScanCount(0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat sesi HP scanner.");
    } finally {
      setRemoteCreating(false);
    }
  };

  const switchRemoteDevice = async () => {
    if (remoteCreating) return;
    const oldCode = remoteSessionCode;
    setRemoteCreating(true);
    try {
      if (oldCode) {
        await apiFetch(`/scan-session/${encodeURIComponent(oldCode)}`, {
          method: "DELETE",
        }).catch(() => {});
      }
      const res = await apiFetch<{ code: string; expiresAt: string }>("/scan-session", {
        method: "POST",
      });
      setRemoteSessionCode(res.code);
      setRemoteExpiresAt(res.expiresAt);
      setRemoteScanCount(0);
      toast.success("QR baru siap. Scan dari perangkat scanner pengganti.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengganti perangkat scanner.");
    } finally {
      setRemoteCreating(false);
    }
  };

  const disconnectRemoteSession = async () => {
    const code = remoteSessionCode;
    setRemoteSessionCode(null);
    setRemoteExpiresAt(null);
    setRemoteScanCount(0);
    if (!code) return;
    try {
      await apiFetch(`/scan-session/${encodeURIComponent(code)}`, { method: "DELETE" });
      toast.info("HP scanner diputuskan.");
    } catch {
      // Sesi akan tetap kedaluwarsa otomatis di server.
    }
  };

  useEffect(() => {
    if (!remoteSessionCode) return;
    let active = true;
    const poll = async () => {
      if (!active || document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const res = await apiFetch<{
          active: boolean;
          events: Array<{ id: string; barcode: string }>;
        }>(`/scan-session/${encodeURIComponent(remoteSessionCode)}/events`);
        if (!active) return;
        if (!res.active) {
          setRemoteSessionCode(null);
          setRemoteExpiresAt(null);
          toast.info("Sesi HP scanner telah berakhir.");
          return;
        }
        if (res.events.length > 0) {
          setRemoteScanCount((n) => n + res.events.length);
          for (const ev of res.events) {
            scanHandler.current(ev.barcode);
          }
        }
      } catch {
        // Abaikan gangguan jaringan sesaat; akan dicoba lagi pada siklus berikutnya.
      }
    };
    const timer = window.setInterval(() => void poll(), 1200);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [remoteSessionCode, toast]);

  const ubahQtyKeranjang = (item: (typeof items)[number], qtyBaru: number) => {
    if (qtyBaru <= 0) {
      removeItem(item.key);
      return;
    }
    const terpakaiLain = items
      .filter((i) => i.produk.id === item.produk.id && i.key !== item.key)
      .reduce((acc, i) => acc + i.qty * i.faktorKonversi, 0);
    const totalBaru = terpakaiLain + qtyBaru * item.faktorKonversi;
    if (totalBaru > item.produk.stok) {
      toast.error(
        `Stok "${item.produk.nama}" tidak mencukupi. Tersisa ${Math.max(
          0,
          item.produk.stok - terpakaiLain
        )} ${item.produk.satuan || "pcs"}.`
      );
      return;
    }
    updateQty(item.key, qtyBaru);
  };

  const handleCheckout = async (opsi?: { sudahValidasi?: boolean }) => {
    if (submitting || items.length === 0) return;
    if (metode === "QRIS" && !online) {
      toast.error("Pembayaran QRIS membutuhkan koneksi internet.");
      return;
    }
    if (metode === "KASBON" && !pelangganId) {
      toast.error("Pilih pelanggan terlebih dahulu untuk kasbon.");
      return;
    }
    if (metode === "TUNAI" && nominalBayar < total) {
      toast.error("Nominal uang diterima kurang dari total.");
      return;
    }

    if (!clientRefRef.current) {
      clientRefRef.current = `POS-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
    }

    if (!online) {
      // Simpan ke antrean offline (bilangan bulat rupiah)
      const subtotalBulat = Math.round(subtotal);
      const diskonBulat = Math.round(diskon);
      const totalBulat = Math.round(total);
      const bayarBulat =
        metode === "TUNAI" ? Math.round(nominalBayar) : undefined;
      const kembalianBulat =
        bayarBulat !== undefined ? Math.max(0, bayarBulat - totalBulat) : undefined;

      const payload = {
        metodeBayar: metode,
        pelangganId: pelangganId || undefined,
        anggotaId: anggotaId || undefined,
        subtotal: subtotalBulat,
        diskon: diskonBulat,
        total: totalBulat,
        bayar: bayarBulat,
        kembalian: kembalianBulat,
        clientRef: clientRefRef.current,
        items: items.map((i) => ({
          produkId: i.produk.id,
          ...(i.satuanJualId ? { satuanJualId: i.satuanJualId } : {}),
          qty: i.qty,
          satuan: i.namaSatuan,
          faktorKonversi: i.faktorKonversi,
          qtyDasar: i.qty * i.faktorKonversi,
        })),
      };

      const clientRef = await enqueueOfflineOperation({
        type: "TRANSAKSI_CREATE",
        payload,
        createdAt: Date.now(),
        clientRef: clientRefRef.current,
        clientTransactionId: clientRefRef.current,
      });

      playPosSound("payment");
      toast.info(
        `Tersimpan di perangkat, menunggu sinkronisasi (${clientRef}).`
      );
      clear();
      setBayarInput("");
      setAnggotaId("");
      setMobileCartOpen(false);
      clientRefRef.current = null;
      setSubmitting(false);

      return;
    }

    setSubmitting(true);
    try {
      let itemsKirim = items;
      if (!opsi?.sudahValidasi) {
        // Cek ulang harga, satuan, status, dan stok ke backend sebelum bayar.
        const katalog = await ambilKatalogPos();
        setProdukList(katalog);
        const hasil = validasiKeranjang(items, katalog);
        if (hasil.perubahan.length > 0) {
          setItems(hasil.items);
          setValidasiKeranjangHasil(hasil);
          if (hasil.items.length === 0) {
            toast.error("Semua item di keranjang sudah tidak dapat dijual.");
          } else {
            toast.info("Keranjang diperbarui. Periksa perubahan lalu konfirmasi.");
          }
          return;
        }
        itemsKirim = hasil.items;
      }

      const payload = {
        metodeBayar: metode,
        pelangganId: pelangganId || undefined,
        anggotaId: anggotaId || undefined,
        diskon,
        bayar: metode === "TUNAI" ? nominalBayar : undefined,
        clientRef: clientRefRef.current,
        items: itemsKirim.map((i) => ({
          produkId: i.produk.id,
          ...(i.satuanJualId ? { satuanJualId: i.satuanJualId } : {}),
          qty: i.qty,
          satuan: i.namaSatuan,
          faktorKonversi: i.faktorKonversi,
          qtyDasar: i.qty * i.faktorKonversi,
        })),
      };

      const res = await transaksiApi.create(payload);

      if (metode === "QRIS") {
        setQrisAktif({
          transaksiId: res.id,
          paymentId: res.payment?.id,
          nominal: res.payment?.amount ?? total,
        });
        setMobileCartOpen(false);
      } else {
        const pelangganTransaksi = pelangganAktif;
        playPosSound("payment");
        toast.success(`Transaksi ${res.kode ?? ""} berhasil disimpan.`);
        clear();
        setBayarInput("");
        setAnggotaId("");
        setMobileCartOpen(false);
        await reloadProduk();

        let struk: TransaksiDTO = {
          ...res,
          pelanggan:
            res.pelanggan ??
            (pelangganTransaksi
              ? {
                  id: pelangganTransaksi.id,
                  nama: pelangganTransaksi.nama,
                  telepon: pelangganTransaksi.telepon,
                }
              : null),
          user: res.user ?? (user ? { id: user.id, nama: user.nama } : null),
        };
        try {
          struk = await transaksiApi.detail(res.id);
        } catch {
          // Tetap tampilkan struk dari data transaksi yang baru tersimpan.
        }
        setStrukTransaksi(struk);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memproses transaksi.";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleKosongkan = () => {
    clear();
    setBayarInput("");
    setAnggotaId("");
    setClearOpen(false);
  };

  /* ---------- Bagian-bagian keranjang (dipakai desktop & drawer mobile) ---------- */

  const cartPelanggan = (
    <div className="space-y-2">
      <CustomerSelector
        customers={pelangganList}
        value={pelangganId ?? ""}
        onChange={setPelangganId}
        onAddNew={canCreatePelanggan ? () => setCustomerModalOpen(true) : undefined}
        placeholder="Pilih pelanggan"
        aria-label="Pelanggan"
      />
      {anggotaList.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-app-muted">Yang mengambil</p>
          <div role="group" aria-label="Yang mengambil" className="flex flex-wrap gap-1.5">
            <FilterChip active={!anggotaId} onClick={() => setAnggotaId("")}>
              {pelangganAktif?.nama ?? "Pelanggan"}
            </FilterChip>
            {anggotaList.map((a) => (
              <FilterChip
                key={a.id}
                active={anggotaId === a.id}
                onClick={() => setAnggotaId(a.id)}
              >
                {a.nama}
              </FilterChip>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const cartItems =
    items.length === 0 ? (
      <Empty
        title="Keranjang kosong"
        description="Ketuk barang untuk menambahkan."
        className="border-0 py-10"
      />
    ) : (
      <div>
        {items.map((item) => (
          <ListRow
            key={item.key}
            title={item.produk.nama}
            description={
              <span className="tabular-nums">
                <span className="font-medium text-app-text">{item.namaSatuan}</span>
                {" · "}
                {item.qty} × {formatRupiah(item.hargaSatuan)}
              </span>
            }
            className="items-center gap-2 border-b-0 py-2.5 first:pt-0 last:pb-0"
            trailing={
              <Stack direction="row" align="center" gap="xs">
                <IconButton
                  size="sm"
                  label={item.qty <= 1 ? "Hapus item" : "Kurangi jumlah"}
                  icon={<Minus className="h-3.5 w-3.5" />}
                  onClick={() => ubahQtyKeranjang(item, item.qty - 1)}
                  className="h-9 w-9 text-app-muted lg:h-7 lg:w-7"
                />
                <span className="w-5 text-center text-sm tabular-nums text-app-text">
                  {item.qty}
                </span>
                <IconButton
                  size="sm"
                  label="Tambah jumlah"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => ubahQtyKeranjang(item, item.qty + 1)}
                  className="h-9 w-9 text-app-muted lg:h-7 lg:w-7"
                />
                <span className="w-[4.5rem] shrink-0 text-right text-sm tabular-nums text-app-text sm:w-20">
                  {formatRupiah(item.hargaSatuan * item.qty)}
                </span>
              </Stack>
            }
          />
        ))}
      </div>
    );

  const cartPembayaran = (
    <Stack gap="lg">
      <div className="space-y-1">
        {diskon > 0 && (
          <>
            <div className="flex justify-between text-sm text-app-muted">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatRupiah(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm text-danger">
              <span>Diskon</span>
              <span className="tabular-nums">-{formatRupiah(diskon)}</span>
            </div>
          </>
        )}
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-app-muted">Total</span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums text-app-text">
            {formatRupiah(total)}
          </span>
        </div>
      </div>

      {/* Metode bayar: tab 3 kolom dengan ikon */}
      <div className="space-y-1">
        <p className="text-xs text-app-muted">Metode pembayaran</p>
        <div
          role="tablist"
          aria-label="Metode pembayaran"
          className="grid grid-cols-3 border-b border-app-border"
        >
          {METODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const aktif = metode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={aktif}
                onClick={() => setMetode(opt.value)}
                className={cn(
                  "-mb-px flex min-h-[44px] items-center justify-center gap-1.5 border-b-2 px-2 text-sm transition-colors lg:min-h-10",
                  "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none",
                  aktif
                    ? "border-app-primary font-semibold text-app-text"
                    : "border-transparent text-app-muted hover:text-app-text"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {metode === "TUNAI" && (
        <div className="space-y-2">
          {/* Tampilan nominal + tombol C (hapus semua) */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 text-left">
              <p className="text-sm text-app-muted">Masukkan Nominal</p>
              <p className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-lg text-app-muted">Rp</span>
                <span
                  aria-label="Nominal uang diterima"
                  className={cn(
                    "truncate text-4xl font-semibold leading-none tracking-tight tabular-nums",
                    nominalBayar > 0 ? "text-app-text" : "text-app-muted/70"
                  )}
                >
                  {nominalBayar.toLocaleString("id-ID")}
                </span>
              </p>
              <p
                role="status"
                className={cn(
                  "mt-1.5 text-xs tabular-nums",
                  nominalBayar >= total && total > 0 ? "text-success" : "text-warning"
                )}
              >
                {items.length === 0
                  ? "\u00A0"
                  : nominalBayar === 0
                    ? "Masukkan nominal uang diterima."
                    : nominalBayar >= total
                      ? `Kembalian ${formatRupiah(kembalian)}`
                      : `Kurang ${formatRupiah(total - nominalBayar)}`}
              </p>
            </div>
            <IconButton
              label="Hapus semua nominal"
              icon={<span className="text-base font-medium">C</span>}
              variant="secondary"
              size="lg"
              disabled={!bayarInput}
              onClick={hapusSemua}
              className="shrink-0 rounded-full"
            />
          </div>

          {/* Nominal cepat */}
          <div className="grid grid-cols-4 gap-1.5">
            {NOMINAL_CEPAT.map((n) => (
              <Button
                key={n}
                variant="secondary"
                size="sm"
                onClick={() => setBayarInput(String(nominalBayar + n))}
                className="px-0 tabular-nums"
              >
                +{n / 1000}rb
              </Button>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            disabled={total <= 0}
            onClick={() => setBayarInput(String(total))}
          >
            Uang pas
          </Button>

          {/* Keypad: tersembunyi secara bawaan; keyboard fisik tetap berfungsi */}
          <Button
            variant="ghost"
            size="sm"
            fullWidth
            aria-expanded={keypadOpen}
            leftIcon={<Keyboard className="h-4 w-4" />}
            onClick={() => setKeypadOpen((v) => !v)}
            className="text-app-muted"
          >
            {keypadOpen ? "Sembunyikan keypad" : "Tampilkan keypad"}
            <ChevronDown
              className={cn("ml-1 h-4 w-4 transition-transform", keypadOpen && "rotate-180")}
              aria-hidden
            />
          </Button>
          {keypadOpen && (
          <div className="grid grid-cols-3 gap-0.5">
            {KEYPAD_ATAS.map((d) => (
              <Button
                key={d}
                variant="ghost"
                onClick={() => ketikDigit(d)}
                className="h-11 text-lg font-normal tabular-nums lg:h-10"
              >
                {d}
              </Button>
            ))}
            <Button
              variant="ghost"
              onClick={() => ketikDigit("0")}
              className="h-11 text-lg font-normal lg:h-10"
            >
              0
            </Button>
            <Button
              variant="ghost"
              onClick={() => ketikDigit("000")}
              className="h-11 text-lg font-normal lg:h-10"
            >
              000
            </Button>
            <Button
              variant="ghost"
              aria-label="Hapus angka terakhir"
              onClick={hapusDigit}
              className="h-11 lg:h-10"
            >
              <BackspaceIcon className="h-5 w-5" />
            </Button>
          </div>
          )}
        </div>
      )}

      {bayarHint && metode !== "TUNAI" && (
        <Alert tone="warning" className="px-3 py-2 text-xs">
          {bayarHint}
        </Alert>
      )}
    </Stack>
  );

  const cartAksi = (
    <Stack direction="row" align="center" gap="sm">
      <Button
        variant="ghost"
        size="sm"
        disabled={items.length === 0 || submitting}
        onClick={() => setClearOpen(true)}
        className="px-3 text-app-muted"
      >
        Kosongkan
      </Button>
      <Button
        fullWidth
        loading={submitting}
        disabled={bayarDisabled}
        onClick={() => void handleCheckout()}
      >
        Bayar
      </Button>
      {/* Tombol sinkronisasi manual saat offline -> online */}
      {!online && (
        <Button
          variant="outline"
          size="sm"
          disabled={syncProgress.isSyncing}
          onClick={() => void forceSync({ hanyaLocal: false })} className="flex-1"
        >
          Sinkronkan Sekarang
        </Button>
      )}
      {online && syncProgress.isSyncing && (
        <Button
          variant="outline"
          size="sm"
          disabled={syncProgress.processed >= syncProgress.total || syncProgress.status === "error"}
          className="flex-1"
        >
          Sinkronisasi ({syncProgress.processed}/{syncProgress.total})
        </Button>
      )}
    </Stack>
  );

  return (
    <div
      ref={rootRef}
      style={{
        ...(rootHeight ? { height: rootHeight } : null),
        ["--pos-sticky-top" as string]: `${stickyTop}px`,
      }}
      className="flex w-full flex-col gap-4 pb-[calc(var(--bottom-nav-h,5.25rem)+6.5rem)] lg:flex-row lg:items-stretch lg:gap-6 lg:pb-0"
    >
      {/* Indikator status online/offline */}
      <div
        className={online ? "hidden" : "flex items-center justify-between gap-2 mb-2 px-3 py-1 bg-app-surface rounded-lg text-sm text-app-muted"}
      >
        <span className="flex items-center gap-1">
          <svg
            className="h-4 w-4 text-warning"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
          </svg>
          Offline
        </span>
        <span className="text-xs">
          Transaksi disimpan lokal, akan sinkron saat koneksi pulih
        </span>
      </div>
      {/* Katalog produk */}
      <section className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0">
        {/* Header katalog (pencarian + kategori): sticky di bawah header aplikasi pada mobile */}
        <div className="sticky top-[var(--pos-sticky-top,0px)] z-20 -mx-1 flex flex-col gap-3 bg-app-bg px-1 pb-2 pt-2 lg:contents">
        <div className="shrink-0">
        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !search.trim()) return;
            if (cariKandidatBarcodeKatalog(produkList, search).length || /^[\w-]{6,}$/.test(search.trim())) {
              e.preventDefault();
              handleScanCode(search);
            }
          }}
          placeholder="Cari barang, merek, atau scan barcode"
          aria-label="Cari barang"
          leadingIcon={<Search className="h-4 w-4" />}
          trailingIcon={
            <div className="-mr-2 flex items-center gap-0.5">
              <IconButton
                size="sm"
                label="Hubungkan HP Scanner"
                icon={<Smartphone className="h-4 w-4" />}
                onClick={() => setRemoteModalOpen(true)}
                className={remoteSessionCode ? "text-success" : "text-app-muted"}
              />
              <IconButton
                size="sm"
                label="Scan barcode"
                icon={<ScanLine className="h-4 w-4" />}
                onClick={() => setScannerOpen(true)}
                className="text-app-muted"
              />
            </div>
          }
          className="pr-20"
        />
        </div>

        {/* Filter kategori: gulir horizontal, chip aktif otomatis ke tengah */}
        <div
          ref={kategoriRef}
          role="toolbar"
          aria-label="Filter kategori"
          className="-mx-1 flex shrink-0 snap-x items-center gap-1.5 overflow-x-auto scroll-smooth px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <FilterChip
            active={kategoriAktif === "SEMUA"}
            onClick={() => setKategoriAktif("SEMUA")}
          >
            Semua
            {totalProduk > 0 && (
              <span className="tabular-nums opacity-90">{totalProduk}</span>
            )}
          </FilterChip>
          <FilterChip
            active={kategoriAktif === "FAVORIT"}
            onClick={() => setKategoriAktif("FAVORIT")}
          >
            <Star className="h-3 w-3 fill-current" aria-hidden />
            Favorit
            {favoritIds.length > 0 && (
              <span className="tabular-nums opacity-90">{favoritIds.length}</span>
            )}
          </FilterChip>
          {kategoriList.map((kat) => (
            <FilterChip
              key={kat}
              active={kategoriAktif === kat}
              onClick={() => setKategoriAktif(kat)}
            >
              {kat}
            </FilterChip>
          ))}
        </div>
        </div>

        {/* Katalog: hanya area ini yang menggulir di desktop */}
        <div className="lg:-mx-1.5 lg:-mt-1.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-1.5 lg:pb-1.5 lg:pt-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading ? (
          <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 w-full" />
            ))}
          </div>
        ) : filteredProduk.length === 0 ? (
          <Empty
            title="Produk tidak ditemukan"
            description="Coba kata kunci lain atau pilih kategori Semua."
            className="border-0 py-16"
          />
        ) : prefs.showProductImage ? (
          <ProductGrid
            products={filteredProduk}
            prefs={prefs}
            cartQtyMap={cartQtyMap}
            favoritIds={favoritIds}
            onToggleFavorit={toggleFavorit}
            onSelect={handleSelectProduct}
          />
        ) : (
          <ProductList
            products={filteredProduk}
            prefs={prefs}
            cartQtyMap={cartQtyMap}
            onSelect={handleSelectProduct}
          />
        )}
        </div>
      </section>

      {/* Keranjang desktop */}
      <aside className="hidden shrink-0 lg:flex lg:min-h-0 lg:w-[30%] lg:min-w-[320px] lg:flex-col lg:gap-4">
        {/* Pelanggan: tetap */}
        <div className="shrink-0">{cartPelanggan}</div>
        {/* Daftar barang: menggulir bila panjang */}
        <div className="min-h-[7rem] flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{cartItems}</div>
        {/* Total, metode bayar, dan tombol bayar: tetap di bawah */}
        <div className="max-h-[70%] shrink-0 overflow-y-auto border-t border-app-border px-0.5 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {cartPembayaran}
        </div>
        <div className="shrink-0">{cartAksi}</div>
      </aside>

      {/* Penutup area bottom nav + FAB Quick Action: menahan katalog agar tidak tembus di belakang bar dan tombol */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(var(--bottom-nav-h,5.25rem)+2.25rem)] bg-app-surface lg:hidden"
      />

      {/* Bar bawah mobile di atas FAB Quick Action (background solid, tanpa transparansi/blur) */}
      <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h,5.25rem)+2.25rem)] z-30 border-t border-app-border bg-app-surface px-4 py-2.5 lg:hidden">
        <Stack direction="row" align="center" justify="between">
          <div>
            <p className="text-xs text-app-muted">{totalQty} barang</p>
            <p className="text-base font-semibold tabular-nums text-app-text">
              {formatRupiah(total)}
            </p>
          </div>
          <Button
            leftIcon={<ShoppingBag className="h-4 w-4" />}
            onClick={() => setMobileCartOpen(true)}
            className="min-h-[44px] px-5"
          >
            Keranjang
          </Button>
        </Stack>
      </div>

      {/* Keranjang mobile */}
      <SliderDrawer
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title={`Keranjang (${totalQty})`}
        footer={cartAksi}
      >
        <Stack gap="lg" className="pb-2">
          {cartPelanggan}
          {cartItems}
          {cartPembayaran}
        </Stack>
      </SliderDrawer>

      {/* Konfirmasi kosongkan keranjang */}
      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={handleKosongkan}
        title="Kosongkan keranjang?"
        description="Semua barang di keranjang akan dihapus."
        confirmLabel="Kosongkan"
      />

      <RemoteScannerModal
        open={remoteModalOpen}
        onClose={() => setRemoteModalOpen(false)}
        sessionCode={remoteSessionCode}
        expiresAt={remoteExpiresAt}
        receivedCount={remoteScanCount}
        creating={remoteCreating}
        onCreateSession={createRemoteSession}
        onSwitchDevice={switchRemoteDevice}
        onDisconnect={disconnectRemoteSession}
      />

      {/* Scanner barcode / QR */}
      {scannerOpen && <ScannerDrawer
        open={scannerOpen}
        produkList={produkList}
        initialCode={initialScanCode}
        onClose={() => { setScannerOpen(false); setInitialScanCode(undefined); }}
        onAddToCart={(p, satuan) => {
          if (satuan) {
            tambahKeKeranjang(p, satuan, 1, "scan");
          } else {
            handleSelectProduct(p, "scan");
          }
        }}
        onPilihSatuan={(opsi) => {
          sumberPilihan.current = "scan";
          setPilihanSatuan(opsi);
        }}
        onProdukUpdated={reloadProduk}
      />}

      <PilihSatuanModal
        open={pilihanSatuan !== null}
        opsi={pilihanSatuan ?? []}
        onClose={() => setPilihanSatuan(null)}
        onConfirm={(opsi, qty) => {
          if (tambahKeKeranjang(opsi.produk, opsi.satuan, qty, sumberPilihan.current)) {
            setPilihanSatuan(null);
          }
        }}
      />

      {/* Tambah pelanggan baru langsung dari POS */}
      <CustomerFormModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        existingCustomers={pelangganList}
        onSaved={handleCustomerSaved}
        onSelectExisting={handleSelectExistingCustomer}
      />

      {/* Drawer QRIS */}
      <QrisPosPopup
        transaksiId={qrisAktif?.transaksiId ?? null}
        paymentId={qrisAktif?.paymentId}
        nominal={qrisAktif?.nominal ?? 0}
        staticQrisUrl={qrisConfig?.qrisImageUrl ?? undefined}
        merchantName={qrisConfig?.qrisMerchantName ?? undefined}
        onClose={() => setQrisAktif(null)}
        onPaid={() => {
          const transaksiId = qrisAktif?.transaksiId;
          setQrisAktif(null);
          clear();
          setBayarInput("");
          setAnggotaId("");
          void reloadProduk();
          if (!transaksiId) return;
          void transaksiApi
            .detail(transaksiId)
            .then((detail) => {
              if (detail.paymentStatus === "PAID") setStrukTransaksi(detail);
            })
            .catch(() => {
              toast.error(
                "Pembayaran diterima, tetapi struk gagal dimuat. Buka dari Riwayat Transaksi."
              );
            });
        }}
      />

      <StrukDigitalModal
        open={Boolean(strukTransaksi)}
        transaksi={strukTransaksi}
        onClose={() => setStrukTransaksi(null)}
        onTransaksiBaru={() => setStrukTransaksi(null)}
      />

      {/* Konfirmasi perubahan keranjang setelah validasi ulang ke backend */}
      <Modal
        open={validasiKeranjangHasil !== null}
        onClose={() => setValidasiKeranjangHasil(null)}
        title="Keranjang Diperbarui"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Harga, satuan, atau stok produk berubah sebelum pembayaran. Keranjang sudah
            disesuaikan dengan data terbaru.
          </p>
          <ul className="space-y-1.5 text-sm text-app-text">
            {validasiKeranjangHasil?.perubahan.map((p) => (
              <li key={`${p.key}-${p.jenis}`} className="flex gap-2">
                <span aria-hidden="true">•</span>
                <span>{p.pesan}</span>
              </li>
            ))}
          </ul>
          {validasiKeranjangHasil &&
            validasiKeranjangHasil.subtotalLama !==
              validasiKeranjangHasil.subtotalBaru && (
              <div className="flex items-center justify-between rounded-lg bg-app-subtle px-3 py-2 text-sm">
                <span className="text-app-muted">Total berubah</span>
                <span className="font-semibold tabular-nums text-app-text">
                  {formatRupiah(
                    Math.max(0, validasiKeranjangHasil.subtotalLama - diskon)
                  )}{" "}
                  →{" "}
                  {formatRupiah(
                    Math.max(0, validasiKeranjangHasil.subtotalBaru - diskon)
                  )}
                </span>
              </div>
            )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setValidasiKeranjangHasil(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={!validasiKeranjangHasil?.items.length}
              onClick={() => {
                setValidasiKeranjangHasil(null);
                void handleCheckout({ sudahValidasi: true });
              }}
            >
              Lanjutkan Bayar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}