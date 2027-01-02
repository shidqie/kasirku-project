import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { MouseEvent, RefObject, UIEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileDown,
  FileUp,
  Image as ImageIcon,
  Layers,
  MoreHorizontal,
  PackageSearch,
  Plus,
  RotateCcw,
  ScanLine,
  Smartphone,
  Tag,
  ToggleRight,
} from "lucide-react";
import { CancelButton } from "@/components/ui/AppButtons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Alert, Checkbox, IconButton, Input } from "@/components/ui";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import { ScannerDrawer } from "@/features/transaksi/components/scanner/ScannerDrawer";
import { RemoteScannerModal } from "@/features/transaksi/components/scanner/RemoteScannerModal";
import { apiFetch } from "@/lib/api-client";
import { PiutangHeaderMenu } from "@/features/piutang/components/PiutangHeaderMenu";
import {
  ProdukDrawer,
  type ProdukDrawerMode,
  type ProdukSubmitPayload,
  type VarianSubmitPayload,
} from "@/features/produk/components/ProdukDrawer";
import { ImportProdukModal } from "@/features/produk/components/ImportProdukModal";
import { EksporPdfProdukModal } from "@/features/produk/components/EksporPdfProdukModal";
import {
  INITIAL_KATEGORI,
  type ProdukItem,
} from "@/features/produk/types/produk-menu.types";
import { useToast } from "@/hooks/useToast";
import { useProdukCrud } from "@/features/produk/hooks/useProdukCrud";
import { readProdukCols } from "@/features/preferensi/storage";
import { cekKondisi } from "@/features/produk/lib/produk-mapper";
import { MODE_CONTOH_VARIAN, SEED_CONTOH, sedangContoh } from "@/features/produk/lib/produk-contoh";
import {
  downloadProdukCsv,
  downloadProdukXlsx,
} from "@/features/produk/lib/produk-xlsx";
import type {
  AksiLanjutan,
  ProdukGroup,
  ProdukRow,
  StatusFilter,
  StokKey,
} from "@/features/produk/types/produk-row.types";
import { cn } from "@/lib/cn";
import { useAuthStore } from "@/stores/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

/* ---------------------------------------------------------------------------
 * KONTRAK API YANG DIBUTUHKAN HALAMAN INI (backend harus menyediakannya)
 *
 * GET /produk?status=aktif|nonaktif|semua
 *   -> array produk. Produk tunggal: seperti sekarang.
 *      Produk induk: sama, ditambah  merek?: string  dan  varian: ApiVarian[]
 *      (induk TIDAK dijual langsung; hanya pengelompokan).
 *
 * ApiVarian = Produk + { atribut?: string }
 *   - id unik, sku otomatis (mis. PRD-000002-V01), barcode opsional,
 *     satuan dasar, stok, stokMin, hargaBeli, hargaJual, aktif.
 *   - nama boleh berisi nama lengkap ("Cimory Yogurt Strawberry") atau hanya
 *     atribut ("Strawberry"); buatNamaLengkapVarian() menyeragamkannya.
 *
 * POST /produk
 *   -> produk tunggal, atau induk bila body memuat  varian: VarianBaru[]
 *      (atribut, barcode?, hargaBeli, hargaJual, stok, stokMin). Backend membuat
 *      SKU, mis. PRD-000002 untuk induk dan PRD-000002-V01 untuk varian pertama.
 * POST /produk/:indukId/varian   { varian: VarianBaru[] }   <- ENDPOINT BARU
 * PATCH/DELETE /produk/:id (induk maupun varian) sudah dipakai sebelumnya.
 * Menonaktifkan induk harus menonaktifkan seluruh variannya di backend.
 *
 * Impor CSV memakai POST /produk di atas, satu pemanggilan per produk tunggal
 * atau per induk (beserta variannya). Untuk file besar, sebaiknya sediakan
 * endpoint bulk (mis. POST /produk/bulk) lalu pakai itu di handleImport.
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * Kunci scroll halaman di mobile (sama persis dengan halaman Pelanggan)
 * ------------------------------------------------------------------------- */

const MOBILE_QUERY = "(max-width: 639.98px)";

function usePageScrollLockOnMobile(pageRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    let unlock: (() => void) | null = null;

    const lock = () => {
      const start = pageRef.current;
      if (!start) return;

      const targets = new Set<HTMLElement>([document.documentElement, document.body]);
      for (let el = start.parentElement; el; el = el.parentElement) {
        const { overflowY } = getComputedStyle(el);
        if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
          targets.add(el);
        }
      }

      const saved = Array.from(targets).map((el) => ({
        el,
        overflow: el.style.overflow,
        overscroll: el.style.overscrollBehavior,
      }));
      for (const el of targets) {
        el.style.overflow = "hidden";
        el.style.overscrollBehavior = "none";
        el.scrollTop = 0;
      }

      unlock = () => {
        for (const { el, overflow, overscroll } of saved) {
          el.style.overflow = overflow;
          el.style.overscrollBehavior = overscroll;
        }
        unlock = null;
      };
    };

    const sync = () => {
      unlock?.();
      if (mql.matches) lock();
    };

    sync();
    mql.addEventListener("change", sync);
    return () => {
      mql.removeEventListener("change", sync);
      unlock?.();
    };
  }, [pageRef]);
}

/** true di HP (< sm). Dipakai untuk mengganti pagination dengan muat otomatis saat menggulir. */
function useIsMobile() {
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches
  );
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const sync = () => setMobile(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);
  return mobile;
}

/** Jumlah produk (kelompok) yang ditambahkan tiap kali pengguna mendekati dasar daftar di HP. */
const LANGKAH_MUAT = 100;

/* ---------------------------------------------------------------------------
 * Menu aksi per baris (portal, posisi fixed agar tidak terpotong scrollInside)
 * Tiga jenis: produk tunggal, produk induk, varian. Semua aksi memakai id baris
 * itu sendiri.
 * ------------------------------------------------------------------------- */

type ProdukActionsProps = {
  produk: ProdukRow;
  onDetail: (p: ProdukRow) => void;
  onEdit: (p: ProdukRow) => void;
  onDeactivate: (p: ProdukRow) => void;
  onReactivate: (p: ProdukRow) => void;
  onDelete: (p: ProdukRow) => void;
  onLanjutan: (aksi: AksiLanjutan, p: ProdukRow) => void;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canActivate: boolean;
};

type MenuPos = { right: number; top?: number; bottom?: number };

const MENU_HEIGHT = 268;

function ProdukActions({
  produk,
  onDetail,
  onEdit,
  onDeactivate,
  onReactivate,
  onDelete,
  onLanjutan,
  canCreate,
  canUpdate,
  canDelete,
  canActivate,
}: ProdukActionsProps) {
  const [pos, setPos] = useState<MenuPos | null>(null);
  const btnRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isInduk = Boolean(produk.varianCount);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: globalThis.MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btnRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  function toggle() {
    if (pos) {
      setPos(null);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = window.innerWidth - rect.right;
    const flipUp = rect.bottom + MENU_HEIGHT > window.innerHeight;
    setPos(
      flipUp
        ? { right, bottom: window.innerHeight - rect.top + 4 }
        : { right, top: rect.bottom + 4 }
    );
  }

  function run(fn: () => void) {
    setPos(null);
    fn();
  }

  const itemClass =
    "block w-full px-3.5 py-2 text-left text-sm hover:bg-app-subtle focus-visible:bg-app-subtle focus-visible:outline-none";

  const Item = ({
    label,
    onClick,
    tone = "text-app-text",
  }: {
    label: string;
    onClick: () => void;
    tone?: string;
  }) => (
    <Button
      type="button"
      variant="outline"
      role="menuitem"
      className={cn(
        "justify-start rounded-none border-0 bg-transparent shadow-none",
        itemClass,
        tone
      )}
      onClick={() => run(onClick)}
    >
      {label}
    </Button>
  );

  return (
    <>
      <span ref={btnRef} className="inline-flex">
        <Button
          type="button"
          variant="outline"
          onClick={toggle}
          aria-label={`Aksi ${produk.nama}`}
          aria-haspopup="menu"
          aria-expanded={pos !== null}
          className="relative rounded-lg border-0 p-1.5 text-app-muted after:absolute after:left-1/2 after:top-1/2 after:h-10 after:w-10 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:bg-app-subtle hover:text-app-text sm:after:hidden"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </span>
      {pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", right: pos.right, top: pos.top, bottom: pos.bottom }}
            className="z-50 w-52 rounded-xl border border-app-border bg-app-surface py-1 shadow-lg"
          >
            <Item label="Lihat Detail" onClick={() => onDetail(produk)} />
            {canUpdate && (
              <Item
                label={isInduk ? "Edit Produk Induk" : "Edit Produk"}
                onClick={() => onEdit(produk)}
              />
            )}
            {isInduk ? (
              <>
                {canCreate && (
                  <Item label="Tambah Varian" onClick={() => onLanjutan("tambah_varian", produk)} />
                )}
                {canUpdate && (
                  <Item label="Kelola Varian" onClick={() => onLanjutan("kelola_varian", produk)} />
                )}
              </>
            ) : (
              <Item label="Riwayat Stok" onClick={() => onLanjutan("riwayat_stok", produk)} />
            )}
            {(canActivate || canDelete) && <div className="my-1 border-t border-app-border/60" />}
            {canActivate &&
              (produk.aktif ? (
                <Item
                  label="Nonaktifkan Produk"
                  tone="text-warning"
                  onClick={() => onDeactivate(produk)}
                />
              ) : (
                <Item
                  label="Aktifkan Produk"
                  tone="text-success"
                  onClick={() => onReactivate(produk)}
                />
              ))}
            {canDelete && (
              <>
                <div className="my-1 border-t border-app-border/60" />
                <Item
                  label="Hapus Produk"
                  tone="text-danger"
                  onClick={() => onDelete(produk)}
                />
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

/* ---------------------------------------------------------------------------
 * Helper tampilan
 * ------------------------------------------------------------------------- */

const Dash = () => <span className="text-app-muted/50">—</span>;

function hitungMargin(beli: number, jual: number): { text: string; positif: boolean } {
  if (jual <= 0) return { text: "0%", positif: true };
  const pct = ((jual - beli) / jual) * 100;
  return { text: `${pct.toFixed(1)}%`, positif: jual - beli >= 0 };
}

function FotoProduk({ produk, size = "h-10 w-10" }: { produk: ProdukItem; size?: string }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg bg-app-subtle text-app-muted",
        size
      )}
    >
      {produk.foto ? (
        <img src={produk.foto} alt={produk.nama} className={cn("rounded-lg object-cover", size)} />
      ) : (
        <ImageIcon className="h-4 w-4" />
      )}
    </div>
  );
}

/** Harga induk tidak bermakna (dimiliki tiap varian): tampilkan tanda — */
function dashUntukInduk(col: DataTableColumn<ProdukRow>): DataTableColumn<ProdukRow> {
  const original = col.cell;
  return {
    ...col,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cell: ((p: ProdukRow, ...rest: any[]) =>
      p.varianCount ? <Dash /> : (original as any)(p, ...rest)) as DataTableColumn<ProdukRow>["cell"],
  };
}

type RingkasanVarian = {
  min: number;
  max: number;
  jumlah: number;
  habis: number;
  menipis: number;
  totalStok: number | null; // null bila satuan varian berbeda
  satuan: string;
};

function ringkasVarian(varian: ProdukItem[]): RingkasanVarian {
  const aktif = varian.filter((v) => v.aktif);
  const list = aktif.length ? aktif : varian;
  const harga = list.map((v) => v.hargaJual);
  const satuanSama = new Set(list.map((v) => v.satuan.toLowerCase())).size === 1;
  return {
    min: Math.min(...harga),
    max: Math.max(...harga),
    jumlah: list.length,
    habis: list.filter((v) => v.stok <= 0).length,
    menipis: list.filter((v) => v.stok > 0 && v.stok <= v.stokMin).length,
    totalStok: satuanSama ? list.reduce((n, v) => n + v.stok, 0) : null,
    satuan: list[0]?.satuan ?? "",
  };
}

/** Info stok versi HP: teks dan warna seragam untuk produk tunggal, induk, dan varian. */
function stokMobile(
  p: ProdukRow,
  r: RingkasanVarian | undefined
): { text: string; tone: string } | null {
  if (r) {
    if (r.habis === r.jumlah) return { text: "Stok habis", tone: "text-danger" };
    if (r.habis) return { text: `${r.habis} varian habis`, tone: "text-danger" };
    if (r.menipis) return { text: `${r.menipis} varian menipis`, tone: "text-warning" };
    if (r.totalStok === null) return null;
    return {
      text: `Stok ${r.totalStok} ${r.satuan.toLowerCase()}`.trim(),
      tone: "text-app-muted",
    };
  }
  if (p.stokCampur) return null;
  if (p.stok <= 0) return { text: "Stok habis", tone: "text-danger" };
  return {
    text: `Stok ${p.stok} ${p.satuan.toLowerCase()}`.trim(),
    tone: p.stok <= p.stokMin ? "text-warning" : "text-app-muted",
  };
}

function statusStokInduk(r: RingkasanVarian) {
  if (r.habis === r.jumlah) return { text: "Habis", tone: "font-medium text-danger" };
  if (r.habis) return { text: `${r.habis} varian habis`, tone: "font-medium text-warning" };
  if (r.menipis) return { text: `${r.menipis} varian menipis`, tone: "font-medium text-warning" };
  if (r.totalStok === null) return null;
  return { text: String(r.totalStok), tone: "text-app-text" };
}

const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

const EMPTY_VARIAN: ProdukItem[] = [];

const getProdukId = (p: ProdukRow) => p.id;
/** Induk dan variannya satu kelompok: pagination tidak boleh memisahkannya. */
const getKelompokId = (p: ProdukRow) => p.varianOf ?? p.id;

export function ProdukPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageScrollLockOnMobile(pageRef);
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, PERMISSIONS.produkCreate);
  const canUpdate = hasPermission(user, PERMISSIONS.produkUpdate);
  const canDelete = hasPermission(user, PERMISSIONS.produkDelete);
  const canActivate = hasPermission(user, PERMISSIONS.produkActivate);
  const canUpdateHarga = hasPermission(user, PERMISSIONS.hargaUpdate);

  const isMobile = useIsMobile();
  const [batas, setBatas] = useState(LANGKAH_MUAT);

  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<FilterValues>({ status: "aktif" });
  const perVarian = filterValues.tampilan === "per_varian";

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<ProdukDrawerMode>("create");
  const [selectedProduk, setSelectedProduk] = useState<ProdukRow | null>(null);
  const [drawerError, setDrawerError] = useState("");

  const [deactivating, setDeactivating] = useState<ProdukRow | null>(null);
  const [deactivatingBusy, setDeactivatingBusy] = useState(false);
  const [deleting, setDeleting] = useState<ProdukRow | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [drawerInitialBarcode, setDrawerInitialBarcode] = useState("");
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [assignMode, setAssignMode] = useState(false);
  const [assignSearch, setAssignSearch] = useState("");
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [remoteSessionCode, setRemoteSessionCode] = useState<string | null>(null);
  const [remoteExpiresAt, setRemoteExpiresAt] = useState<string | null>(null);
  const [remoteCreating, setRemoteCreating] = useState(false);
  const [remoteScanCount, setRemoteScanCount] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<"all" | "filtered">("all");
  const [exportFormat, setExportFormat] = useState<"xlsx" | "csv">("xlsx");
  const [exportBusy, setExportBusy] = useState(false);
  const [addKategoriOpen, setAddKategoriOpen] = useState(false);
  const [newKategoriName, setNewKategoriName] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBackupDone, setResetBackupDone] = useState(false);
  const [resetBackupBusy, setResetBackupBusy] = useState(false);
  const [resetChecked, setResetChecked] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const canResetAll = user?.role === "OWNER" || user?.role === "ADMIN";
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(
    MODE_CONTOH_VARIAN ? Object.fromEntries(SEED_CONTOH.map((p) => [p.id, true])) : {}
  );

  // TODO(backend): kategori sebaiknya dari API (mis. GET /kategori), bukan localStorage.
  const [kategoriVer, setKategoriVer] = useState(0);
  const kategoriOptions = useMemo(() => {
    void kategoriVer;
    try {
      const raw = localStorage.getItem("kasirku_kategori_list");
      const list = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : INITIAL_KATEGORI;
      return list.filter((k) => k.aktif).sort((a, b) => a.urutan - b.urutan);
    } catch {
      return INITIAL_KATEGORI;
    }
  }, [kategoriVer]);

  const colPrefs = useMemo(readProdukCols, []);

  const filters = useMemo<FilterConfig[]>(
    () => [
      {
        key: "kategori",
        label: "Kategori",
        icon: <Tag />,
        options: kategoriOptions.map((k) => ({ value: k.nama, label: k.nama })),
      },
      {
        key: "kondisi",
        label: "Kondisi produk",
        icon: <PackageSearch />,
        options: [
          { value: "menipis", label: "Stok menipis" },
          { value: "habis", label: "Stok habis" },
          { value: "tanpa_barcode", label: "Tanpa barcode" },
        ],
      },
      {
        key: "status",
        label: "Status",
        icon: <ToggleRight />,
        options: [
          { value: "aktif", label: "Aktif" },
          { value: "nonaktif", label: "Nonaktif" },
        ],
      },
      {
        key: "tampilan",
        label: "Tampilan",
        icon: <Layers />,
        options: [
          { value: "induk", label: "Dikelompokkan" },
          { value: "per_varian", label: "Per Varian" },
        ],
      },
    ],
    [kategoriOptions]
  );

  const kategoriNama = useMemo(() => kategoriOptions.map((k) => k.nama), [kategoriOptions]);

  const statusFilter = (filterValues.status || "semua") as StatusFilter;

  const {
    groups,
    loading,
    error,
    saving,
    reload,
    simpanProduk,
    simpanVarian,
    nonaktifkan,
    aktifkan,
    hapus,
  } = useProdukCrud(statusFilter);

  /* ----- filter + pencarian, per induk ----- */

  const q = query.trim().toLowerCase();
  const kategoriFilter = filterValues.kategori?.toLowerCase();
  const kondisi = (filterValues.kondisi || undefined) as StokKey | undefined;
  const autoBuka = Boolean(q || kondisi);

  const filteredGroups = useMemo(() => {
    const textMatch = (p: ProdukRow) =>
      [p.nama, p.sku, p.barcode, p.kategori, p.merek ?? ""].some((v) =>
        (v ?? "").toLowerCase().includes(q)
      );

    const result: ProdukGroup[] = [];
    for (const g of groups) {
      if (kategoriFilter && g.induk.kategori.toLowerCase() !== kategoriFilter) continue;

      // Data contoh tidak lewat server, jadi filter status dikerjakan di sini
      const contohGroup = sedangContoh(g.induk.id);
      const statusOk = (aktif: boolean) =>
        !contohGroup || !filterValues.status || (filterValues.status === "aktif") === aktif;

      // Produk tunggal
      if (!g.induk.varianCount) {
        if (!statusOk(g.induk.aktif) || !cekKondisi(g.induk, kondisi)) continue;
        if (q && !textMatch(g.induk)) continue;
        result.push(g);
        continue;
      }

      // Produk induk: kondisi stok diperiksa pada tiap varian, bukan stok agregat
      const indukCocok = !q || textMatch(g.induk);
      const varian = g.varian.filter(
        (v) => statusOk(v.aktif) && cekKondisi(v, kondisi) && (indukCocok || textMatch(v))
      );
      if (varian.length > 0 || (!kondisi && indukCocok && g.varian.length === 0)) {
        result.push({ induk: g.induk, varian });
      }
    }
    return result;
  }, [groups, q, kategoriFilter, kondisi, filterValues.status]);

  // Desktop/tablet: pagination ditangani DataTable (sama seperti Pelanggan dan Piutang).
  // HP: tanpa pagination, daftar dimuat bertahap saat menggulir (lihat muatLagi).
  const tampilGroups = useMemo(
    () => (isMobile ? filteredGroups.slice(0, batas) : filteredGroups),
    [isMobile, filteredGroups, batas]
  );

  // Pencarian atau filter berubah: mulai lagi dari batch pertama.
  useEffect(() => {
    setBatas(LANGKAH_MUAT);
  }, [query, filterValues]);

  // Varian disisipkan tepat di bawah induknya yang sedang terbuka.
  // Jika mode "Per Varian" aktif, tampilkan semua produk & varian secara datar tanpa dikelompokkan.
  const rows = useMemo<ProdukRow[]>(
    () =>
      perVarian
        ? tampilGroups
            .flatMap<ProdukRow>((g) => (g.varian.length > 0 ? g.varian : [g.induk]))
            .sort((a, b) => a.nama.localeCompare(b.nama, "id"))
        : tampilGroups.flatMap<ProdukRow>((g) => {
            const terbuka = g.varian.length > 0 && (autoBuka || expandedIds[g.induk.id]);
            return terbuka ? [g.induk, ...g.varian] : [g.induk];
          }),
    [perVarian, tampilGroups, autoBuka, expandedIds]
  );

  // Dengarkan scroll area tabel (scroll tidak bubbling, jadi pakai capture) dan
  // tambah batch berikutnya sebelum pengguna sampai di dasar.
  function muatLagi(e: UIEvent<HTMLDivElement>) {
    if (!isMobile || batas >= filteredGroups.length) return;
    const el = e.target as HTMLElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 600) {
      setBatas((n) => n + LANGKAH_MUAT);
    }
  }

  const rowById = useMemo(() => {
    const map = new Map<string, ProdukRow>();
    for (const g of groups) {
      map.set(g.induk.id, g.induk);
      for (const v of g.varian) map.set(v.id, v);
    }
    return map;
  }, [groups]);

  const selectedVarian = useMemo<ProdukItem[]>(
    () =>
      selectedProduk
        ? groups.find((g) => g.induk.id === selectedProduk.id)?.varian ?? EMPTY_VARIAN
        : EMPTY_VARIAN,
    [groups, selectedProduk]
  );

  // Hanya produk yang bisa dijual (tunggal + varian), induk tidak ikut
  const produkTerjual = useMemo<ProdukItem[]>(
    () => groups.flatMap((g) => (g.induk.varianCount ? g.varian : [g.induk])),
    [groups]
  );

  // Barcode yang sudah ada (sesuai filter status yang sedang dimuat), untuk cek bentrok sebelum impor.
  const barcodeTerpakai = useMemo(
    () => new Set(produkTerjual.map((p) => p.barcode).filter((b): b is string => Boolean(b))),
    [produkTerjual]
  );

  /* ----- aksi ----- */

  function openCreate() {
    if (!canCreate) return;
    setSelectedProduk(null);
    setDrawerInitialBarcode("");
    setDrawerMode("create");
    setDrawerError("");
    setDrawerOpen(true);
  }

  function openCreateWithBarcode(barcode: string) {
    if (!canCreate) return;
    setUnknownBarcode(null);
    setAssignMode(false);
    setSelectedProduk(null);
    setDrawerInitialBarcode(barcode);
    setDrawerMode("create");
    setDrawerError("");
    setDrawerOpen(true);
  }

  async function handleAssignBarcodeToProduk(target: ProdukItem, barcode: string) {
    if (assignBusyId) return;
    setAssignBusyId(target.id);
    try {
      await apiFetch(`/produk/${encodeURIComponent(target.id)}`, {
        method: "PUT",
        body: JSON.stringify({ barcode }),
      });
      toast.success(`Barcode ${barcode} berhasil dipasang ke "${target.nama}".`);
      setUnknownBarcode(null);
      setAssignMode(false);
      setAssignSearch("");
      setQuery(barcode);
      void reload(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengganti barcode produk.";
      toast.error(`${msg} Silakan klik kembali produk untuk mencoba lagi.`);
    } finally {
      setAssignBusyId(null);
    }
  }

  function openDetail(p: ProdukRow) {
    setSelectedProduk(p);
    setDrawerMode("detail");
    setDrawerError("");
    setDrawerOpen(true);
  }

  function openEdit(p: ProdukRow) {
    if (!canUpdate) return;
    setSelectedProduk(p);
    setDrawerMode("edit");
    setDrawerError("");
    setDrawerOpen(true);
  }

  const navigate = useNavigate();

  // Riwayat stok membuka detail mutasi di menu Stok Barang. Cetak barcode tidak ada di menu.
  function aksiLanjutan(aksi: AksiLanjutan, p: ProdukRow) {
    if (aksi === "tambah_varian" || aksi === "kelola_varian") {
      if (aksi === "tambah_varian" && !canCreate) return;
      if (aksi === "kelola_varian" && !canUpdate) return;
      setSelectedProduk(p);
      setDrawerMode(aksi === "tambah_varian" ? "tambah-varian" : "kelola-varian");
      setDrawerError("");
      setDrawerOpen(true);
      return;
    }
    if (aksi === "riwayat_stok") {
      navigate(`/persediaan/stok?produk=${p.id}`);
      return;
    }
    toast.error(`Cetak barcode untuk "${p.nama}" belum tersedia.`);
  }

  // Klik baris: induk -> buka/tutup varian, selain itu -> detail
  function openRow(e: MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("a, button, input, [role='menu']")) return;
    const cell = target.closest("tr")?.querySelector("[data-produk-id]");
    const id = cell?.getAttribute("data-produk-id");
    if (!id) return;
    if (cell?.hasAttribute("data-has-varian")) {
      setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
      return;
    }
    const row = rowById.get(id);
    if (row) openDetail(row);
  }

  const formatSaveError = (message: string) =>
    /silakan.*kembali/i.test(message) ? message : `${message} Silakan klik simpan kembali.`;

  const handleDrawerSubmit = async (payload: ProdukSubmitPayload) => {
    setDrawerError("");
    const res = await simpanProduk(payload, { mode: drawerMode, selected: selectedProduk });
    if (!res.ok) {
      const msg = formatSaveError(res.message);
      setDrawerError(msg);
      toast.error(msg);
      return;
    }
    const { expandId } = res;
    if (expandId) setExpandedIds((prev) => ({ ...prev, [expandId]: true }));
    setDrawerOpen(false);
  };

  const handleVarianSubmit = async (indukId: string, payload: VarianSubmitPayload) => {
    setDrawerError("");
    const res = await simpanVarian(indukId, payload);
    if (!res.ok) {
      const msg = formatSaveError(res.message);
      setDrawerError(msg);
      toast.error(msg);
      return;
    }
    const { expandId } = res;
    if (expandId) setExpandedIds((prev) => ({ ...prev, [expandId]: true }));
    setDrawerOpen(false);
  };

  async function handleDeactivate() {
    if (!deactivating || deactivatingBusy) return;
    setDeactivatingBusy(true);
    const ok = await nonaktifkan(deactivating);
    setDeactivatingBusy(false);
    if (ok) setDeactivating(null);
  }

  async function handleDelete() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    const ok = await hapus(deleting);
    setDeletingBusy(false);
    if (ok) setDeleting(null);
  }

  /* ----- ekspor / impor / kategori / reset ----- */

  function registerLocalCategories(names: string[]): number {
    try {
      const raw = localStorage.getItem("kasirku_kategori_list");
      const existing = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : [...INITIAL_KATEGORI];
      const known = new Set(existing.map((item) => item.nama.trim().replace(/\s+/g, " ").toLowerCase()));
      let urutan = existing.reduce((max, item) => Math.max(max, item.urutan), 0);
      let added = 0;
      for (const rawName of names) {
        const clean = rawName.trim().replace(/\s+/g, " ");
        const norm = clean.toLowerCase();
        if (!clean || known.has(norm)) continue;
        known.add(norm);
        urutan += 1;
        existing.push({
          id: `kat-${Date.now()}-${urutan}`,
          nama: clean,
          deskripsi: "",
          warna: "#3B82F6",
          ikon: "Package",
          urutan,
          aktif: true,
          parentId: null,
        });
        added += 1;
      }
      if (added > 0) {
        localStorage.setItem("kasirku_kategori_list", JSON.stringify(existing));
        setKategoriVer((v) => v + 1);
      }
      return added;
    } catch {
      return 0;
    }
  }

  function handleAddKategori(e: React.FormEvent) {
    e.preventDefault();
    const clean = newKategoriName.trim().replace(/\s+/g, " ");
    if (!clean) {
      toast.error("Nama kategori wajib diisi.");
      return;
    }
    const added = registerLocalCategories([clean]);
    if (added === 0) {
      toast.info(`Kategori "${clean}" sudah ada.`);
    } else {
      toast.success(`Kategori "${clean}" berhasil ditambahkan.`);
    }
    setNewKategoriName("");
    setAddKategoriOpen(false);
  }

  async function handleExportConfirm() {
    const targetGroups = exportScope === "all" ? groups : filteredGroups;
    if (targetGroups.length === 0) {
      toast.error("Tidak ada produk untuk diekspor.");
      return;
    }
    setExportBusy(true);
    try {
      const mergedKategori = Array.from(
        new Set([...kategoriNama, ...groups.map((g) => g.induk.kategori).filter(Boolean)])
      );
      if (exportFormat === "xlsx") {
        await downloadProdukXlsx(targetGroups, mergedKategori);
        toast.success("File Excel (.xlsx) berhasil diunduh.");
      } else {
        downloadProdukCsv(targetGroups);
        toast.success("File CSV berhasil diunduh.");
      }
      setExportOpen(false);
    } catch {
      toast.error("Gagal mengekspor data produk.");
    } finally {
      setExportBusy(false);
    }
  }

  async function handleImported(newKategoriNames: string[]) {
    registerLocalCategories(newKategoriNames);
    await reload(true);
  }

  async function handleResetBackupDownload() {
    if (resetBackupBusy) return;
    setResetBackupBusy(true);
    try {
      const mergedKategori = Array.from(
        new Set([...kategoriNama, ...groups.map((g) => g.induk.kategori).filter(Boolean)])
      );
      await downloadProdukXlsx(groups, mergedKategori);
      setResetBackupDone(true);
      toast.success("Backup .xlsx berhasil diunduh.");
    } catch {
      setResetBackupDone(false);
      toast.error("Gagal membuat backup .xlsx. Reset dibatalkan.");
    } finally {
      setResetBackupBusy(false);
    }
  }

  async function handleResetAllConfirm() {
    if (resetBusy || !resetBackupDone || !resetChecked || resetConfirmText !== "Reset Data Produk") return;
    if (!navigator.onLine) {
      toast.error("Reset data produk wajib dilakukan saat online.");
      return;
    }
    setResetBusy(true);
    try {
      const res = await apiFetch<{ jumlahProduk: number }>("/produk/reset-all", {
        method: "POST",
      });
      toast.success(`${res.jumlahProduk} produk berhasil direset (soft delete). Riwayat transaksi tetap aman.`);
      setResetOpen(false);
      setResetBackupDone(false);
      setResetChecked(false);
      setResetConfirmText("");
      await reload(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mereset data produk.");
    } finally {
      setResetBusy(false);
    }
  }

  const ringkasan = useMemo(
    () =>
      new Map(
        groups
          .filter((g) => g.varian.length > 0)
          .map((g) => [g.induk.id, ringkasVarian(g.varian)])
      ),
    [groups]
  );

  // Urutan kolom: Produk, SKU / Barcode, Satuan, Stok, Harga Beli, Harga Jual, Margin, Aksi
  //  < sm : Produk (+ info bertumpuk), Harga jual, Aksi
  //  sm   : + Stok
  //  md   : + Satuan
  //  lg   : + SKU / Barcode
  //  xl   : + Harga beli, Margin
  const columns: DataTableColumn<ProdukRow>[] = [
    {
      id: "produk",
      header: "Produk",
      className: "relative min-w-0 max-w-[320px] py-3 text-sm sm:py-4",
      cell: (p) => {
        const stok = colPrefs.stok ? stokMobile(p, ringkasan.get(p.id)) : null;
        if (p.varianOf) {
          return (
            <div
              className={cn(
                "min-w-0",
                colPrefs.foto ? "pl-20" : "pl-7"
              )}
              data-produk-id={p.id}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-y-px left-[22px] w-px bg-app-border sm:left-[26px]"
              />
              <div className="flex items-center gap-3">
                <p className="truncate text-sm text-app-text" title={p.nama}>
                  {p.nama}
                </p>
                {!p.aktif && <Badge tone="neutral">Nonaktif</Badge>}
              </div>
              <p className="truncate text-xs text-app-muted sm:hidden">{p.kategori}</p>
              {p.barcode && (
                <p className="hidden truncate text-xs text-app-muted sm:block lg:hidden">
                  {p.barcode}
                </p>
              )}
              {stok && (
                <p className={cn("truncate text-xs sm:hidden", stok.tone)}>{stok.text}</p>
              )}
            </div>
          );
        }

        const expanded = Boolean(p.varianCount && (autoBuka || expandedIds[p.id]));
        const Chevron = expanded ? ChevronDown : ChevronRight;
        return (
          <div
            className="flex min-w-0 items-center gap-3"
            data-produk-id={p.id}
            {...(p.varianCount ? { "data-has-varian": "" } : {})}
          >
            {p.varianCount ? (
              <button
                type="button"
                className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded text-app-muted after:absolute after:left-1/2 after:top-1/2 after:h-10 after:w-10 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:bg-app-subtle sm:after:hidden"
                aria-label={`Varian ${p.nama}`}
                aria-expanded={expanded}
                disabled={autoBuka}
                onClick={() => setExpandedIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
              >
                <Chevron className="h-4 w-4" />
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <div className="flex min-w-0 items-center gap-3">
              {colPrefs.foto && <FotoProduk produk={p} />}
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <p className="truncate font-medium text-app-text">{p.nama}</p>
                  {!p.aktif && <Badge tone="neutral">Nonaktif</Badge>}
                </div>
                <p className="truncate text-xs text-app-muted">
                  {p.kategori}
                  {p.merek && <span className="hidden sm:inline">{` · ${p.merek}`}</span>}
                  {p.varianCount ? (
                    <span className={colPrefs.barcode ? "lg:hidden" : ""}>
                      {` · ${p.varianCount} varian`}
                    </span>
                  ) : (
                    p.barcode && (
                      <span className="hidden sm:inline lg:hidden">{` · ${p.barcode}`}</span>
                    )
                  )}
                </p>
                {stok && (
                  <p className={cn("truncate text-xs sm:hidden", stok.tone)}>{stok.text}</p>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    ...(colPrefs.barcode
      ? [
          {
            id: "sku_barcode",
            header: "Barcode",
            hideBelow: "lg" as const,
            nowrap: true,
            className: "text-xs",
            cell: (p: ProdukRow) =>
              p.varianCount ? (
                <span className="text-app-muted">{p.varianCount} varian</span>
              ) : (
                <p className="truncate font-mono-label text-app-muted">
                  {p.barcode || <span className="italic opacity-75">Tanpa Barcode</span>}
                </p>
              ),
            mobileCell: () => null,
          },
        ]
      : []),
    {
      id: "satuan",
      header: "Satuan",
      hideBelow: "md" as const,
      nowrap: true,
      className: "text-sm capitalize text-app-muted",
      cell: (p: ProdukRow) => p.satuan || <Dash />,
      mobileCell: () => null,
    },
    ...(colPrefs.stok
      ? [
          {
            id: "stok",
            header: "Stok",
            hideBelow: "sm" as const,
            align: "right" as const,
            nowrap: true,
            className: "text-sm tabular-nums",
            cell: (p: ProdukRow) => {
              const r = ringkasan.get(p.id);
              const s = r
                ? statusStokInduk(r)
                : p.stokCampur
                  ? null
                  : {
                      text: p.stok <= 0 ? "Habis" : String(p.stok),
                      tone:
                        p.stok <= 0
                          ? "font-medium text-danger"
                          : p.stok <= p.stokMin
                            ? "font-medium text-warning"
                            : "text-app-text",
                    };
              return s ? <span className={s.tone}>{s.text}</span> : <Dash />;
            },
            // info stok di HP sudah tampil di kolom Produk
            mobileCell: () => null,
          },
        ]
      : []),
    ...(colPrefs.hargaBeli
      ? [
          dashUntukInduk({
            ...currencyColumn<ProdukRow>("hargaBeli", "Harga beli", (p) => p.hargaBeli, {
              className: "whitespace-nowrap text-sm tabular-nums text-app-muted",
            }),
            hideBelow: "xl" as const,
            nowrap: true,
            mobileCell: () => null,
          }),
        ]
      : []),
    (() => {
      const col: DataTableColumn<ProdukRow> = {
        ...currencyColumn<ProdukRow>("hargaJual", "Harga jual", (p) => p.hargaJual, {
          className: "whitespace-nowrap py-2 text-xs font-medium tabular-nums sm:py-3.5 sm:text-sm",
        }),
        width: undefined,
        nowrap: true,
        headerClassName: "w-24 sm:w-auto",
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const asliCell = col.cell as any;
      return {
        ...col,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cell: ((p: ProdukRow, ...rest: any[]) => {
          if (!p.varianCount) return asliCell(p, ...rest);
          const r = ringkasan.get(p.id);
          if (!r) return <Dash />;
          if (r.min === r.max) return rupiah(r.min);
          return (
            <span className="inline-flex flex-col items-end sm:flex-row sm:gap-1">
              <span>{rupiah(r.min)}</span>
              <span>– {rupiah(r.max)}</span>
            </span>
          );
        }) as DataTableColumn<ProdukRow>["cell"],
      };
    })(),
    ...(colPrefs.margin
      ? [
          {
            id: "margin",
            header: "Margin",
            hideBelow: "xl" as const,
            align: "right" as const,
            nowrap: true,
            className: "text-sm font-medium tabular-nums",
            cell: (p: ProdukRow) => {
              if (p.varianCount) return <Dash />;
              const m = hitungMargin(p.hargaBeli, p.hargaJual);
              return <span className={m.positif ? "text-success" : "text-danger"}>{m.text}</span>;
            },
            mobileCell: () => null,
          },
        ]
      : []),
    {
      id: "aksi",
      header: "Aksi",
      align: "center",
      headerClassName: "w-11 sm:w-12",
      className: "py-2 sm:py-3.5",
      cell: (p) => (
        <ProdukActions
          produk={p}
          onDetail={openDetail}
          onEdit={openEdit}
          onDeactivate={setDeactivating}
          onReactivate={aktifkan}
          onDelete={setDeleting}
          onLanjutan={aksiLanjutan}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          canActivate={canActivate}
        />
      ),
    },
  ];

  const isEmpty = !loading && !error && groups.length === 0;
  const hasFilter =
    Boolean(filterValues.kategori) ||
    Boolean(filterValues.kondisi) ||
    filterValues.status !== "aktif";

  // Menu titik tiga di header: Tambah produk, Import, Export CSV.
  const headerMenuItems = [
    ...(canCreate
      ? [
          {
            label: "Tambah produk",
            icon: <Plus className="h-4 w-4" />,
            onClick: openCreate,
          },
          {
            label: "Tambah kategori",
            icon: <Tag className="h-4 w-4" />,
            onClick: () => {
              setNewKategoriName("");
              setAddKategoriOpen(true);
            },
          },
          {
            label: "Import produk (.xlsx / .csv)",
            icon: <FileUp className="h-4 w-4" />,
            onClick: () => setImportOpen(true),
          },
        ]
      : []),
    {
      label: "Hubungkan HP Scanner",
      icon: <Smartphone className="h-4 w-4" />,
      onClick: () => setRemoteModalOpen(true),
    },
    {
      label: "Export Excel / CSV",
      icon: <FileDown className="h-4 w-4" />,
      onClick: () => {
        setExportScope("all");
        setExportFormat("xlsx");
        setExportOpen(true);
      },
    },
    {
      label: "Ekspor PDF Daftar Harga",
      icon: <FileDown className="h-4 w-4" />,
      onClick: () => setPdfOpen(true),
    },
    ...(canResetAll
      ? [
          {
            label: "Reset Semua Data Produk",
            icon: <RotateCcw className="h-4 w-4 text-danger" />,
            onClick: () => {
              setResetBackupDone(false);
              setResetChecked(false);
              setResetConfirmText("");
              setResetOpen(true);
            },
          },
        ]
      : []),
  ];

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
          const last = res.events[res.events.length - 1];
          const code = last.barcode.trim();
          const codeNoZero = code.replace(/^0+/, "");
          const cocok = produkTerjual.find((p) => {
            const pb = (p.barcode ?? "").trim();
            return pb && (pb === code || pb.replace(/^0+/, "") === codeNoZero);
          });
          setQuery(code);
          if (cocok) {
            toast.info(`Barang sudah ada: ${cocok.nama}`);
            void reload(true);
          } else {
            setAssignMode(false);
            setAssignSearch("");
            setUnknownBarcode(code);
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
  }, [remoteSessionCode, reload, toast, produkTerjual]);

  // Tombol scan di ujung kolom pencarian (di toolbar tabel).
  const scanButton = (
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
  );

  return (
    <>
      <div
        ref={pageRef}
        className="mx-auto flex h-[calc(100dvh-var(--page-offset,7rem))] w-full min-w-0 max-w-7xl flex-col space-y-3 sm:space-y-4"
      >
        {/* HP: judul di tengah, menu di kanan (sama seperti Piutang).
            sm ke atas: judul kiri, menu kanan. */}
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:justify-between sm:gap-3">
          {/* HP: tombol back ke Beranda. Desktop: tidak ditampilkan. */}
          <IconButton
            size="sm"
            label="Kembali ke Beranda"
            icon={<ArrowLeft className="h-4 w-4" />}
            className="-ml-2 justify-self-start sm:hidden"
            onClick={() => navigate("/")}
          />
          <h1 className="min-w-0 truncate text-center text-base font-semibold leading-tight tracking-tight sm:text-left sm:text-xl lg:text-2xl">
            Produk &amp; Harga
          </h1>
          <div className="flex shrink-0 items-center gap-2 justify-self-end">
            <PiutangHeaderMenu items={headerMenuItems} />
          </div>
        </header>

        {/* Satu tabel untuk semua ukuran layar (sama seperti Piutang): di HP kolom disusun
            bertumpuk lewat mobileCell, pencarian + tombol filter satu baris di toolbar. */}
        <div className="produk-table-area min-h-0 min-w-0 flex-1 [&_tbody_tr]:cursor-pointer" onClick={openRow} onScrollCapture={muatLagi}>
          <style>{`
            .produk-table-area, .produk-table-area * {
              scrollbar-width: none;
              -ms-overflow-style: none;
            }
            .produk-table-area::-webkit-scrollbar,
            .produk-table-area *::-webkit-scrollbar {
              display: none;
              width: 0;
              height: 0;
            }
            @media (max-width: 639.98px) {
              .produk-table-area > div > div > .overflow-auto {
                padding-bottom: 6rem;
              }
            }
          `}</style>
          <DataTable
            columns={columns}
            fixedLayout={isMobile}
            scrollInside
            paginated={!isMobile}
            defaultPageSize={perVarian ? 250 : 100}
            desktopPageSize={perVarian ? 250 : 100}
            data={rows}
            getRowId={getProdukId}
            getRowGroupId={perVarian ? undefined : getKelompokId}
            loading={loading}
            error={error}
            onRetry={() => reload()}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari barang atau barcode"
            searchTrailing={scanButton}
            filters={filters}
            filterValues={filterValues}
            onFilterChange={(v) =>
              setFilterValues(Object.keys(v).length === 0 ? { status: "aktif" } : v)
            }
            noun="produk"
            emptyTitle={isEmpty ? "Belum ada produk" : "Produk tidak ditemukan"}
            emptyDescription={
              isEmpty
                ? undefined
                : query.trim()
                  ? `Tidak ada hasil untuk "${query.trim()}"${hasFilter ? " dengan filter yang dipilih" : ""}.`
                  : "Tidak ada produk yang cocok dengan filter yang dipilih."
            }
          />
        </div>
      </div>

      <ProdukDrawer
        open={drawerOpen}
        mode={drawerMode}
        produk={selectedProduk}
        varian={selectedVarian}
        saving={saving}
        serverError={drawerError}
        initialBarcode={drawerInitialBarcode}
        onClose={() => !saving && setDrawerOpen(false)}
        onSwitchMode={(nextMode) => {
          setDrawerError("");
          setDrawerMode(nextMode);
        }}
        onSubmit={handleDrawerSubmit}
        onSubmitVarian={handleVarianSubmit}
        canUpdate={canUpdate}
        canUpdateHarga={canUpdateHarga}
      />

      <Modal
        open={deactivating !== null}
        onClose={() => !deactivatingBusy && setDeactivating(null)}
        title="Nonaktifkan Produk"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Nonaktifkan produk{" "}
            <strong className="font-semibold text-app-text">{deactivating?.nama}</strong>?
            {deactivating?.varianCount
              ? ` Seluruh ${deactivating.varianCount} variannya ikut dinonaktifkan dan tidak bisa dijual di kasir.`
              : " Produk ini tidak akan ditampilkan pada halaman kasir."}{" "}
            Riwayat transaksi dan persediaan tetap tersimpan.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <CancelButton onClick={() => setDeactivating(null)} disabled={deactivatingBusy} />
            <Button
              type="button"
              variant="danger"
              onClick={handleDeactivate}
              disabled={deactivatingBusy}
            >
              Nonaktifkan
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => !deletingBusy && setDeleting(null)}
        title="Hapus Produk"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-app-muted">
            Yakin ingin menghapus{" "}
            <strong className="font-semibold text-app-text">{deleting?.nama}</strong>? Produk
            tidak akan tersedia lagi di POS.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <CancelButton onClick={() => setDeleting(null)} disabled={deletingBusy} />
            <Button
              type="button"
              variant="danger"
              onClick={handleDelete}
              disabled={deletingBusy}
            >
              Hapus Produk
            </Button>
          </div>
        </div>
      </Modal>

      <ImportProdukModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        kategoriValid={kategoriNama}
        onImported={handleImported}
      />

      {/* Modal Tambah Kategori Manual */}
      <Modal
        open={addKategoriOpen}
        onClose={() => setAddKategoriOpen(false)}
        title="Tambah Kategori"
        size="sm"
      >
        <form onSubmit={handleAddKategori} className="space-y-4">
          <Input
            value={newKategoriName}
            onChange={(e) => setNewKategoriName(e.target.value)}
            placeholder="Contoh: Minuman Dingin"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setAddKategoriOpen(false)} />
            <Button type="submit">Simpan Kategori</Button>
          </div>
        </form>
      </Modal>

      {/* Modal Export Excel / CSV */}
      <Modal
        open={exportOpen}
        onClose={() => {
          if (!exportBusy) setExportOpen(false);
        }}
        title="Export Data Produk"
        size="sm"
      >
        <div className="space-y-4 text-sm">
          <div className="space-y-2">
            <p className="font-medium text-app-text">Cakupan Data</p>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                checked={exportScope === "all"}
                onChange={() => setExportScope("all")}
              />
              <span>Semua produk ({groups.length} grup)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                checked={exportScope === "filtered"}
                onChange={() => setExportScope("filtered")}
              />
              <span>Sesuai filter yang aktif ({filteredGroups.length} grup)</span>
            </label>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-app-text">Format File</p>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                checked={exportFormat === "xlsx"}
                onChange={() => setExportFormat("xlsx")}
              />
              <span>Excel (.xlsx) — direkomendasikan</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                checked={exportFormat === "csv"}
                onChange={() => setExportFormat("csv")}
              />
              <span>CSV (UTF-8, titik koma)</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CancelButton onClick={() => setExportOpen(false)} disabled={exportBusy} />
            <Button onClick={() => void handleExportConfirm()} loading={exportBusy}>
              Unduh File
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Reset Semua Data Produk (Admin/Owner Only) */}
      <Modal
        open={resetOpen}
        onClose={() => {
          if (!resetBusy) setResetOpen(false);
        }}
        title="Reset Semua Data Produk"
        size="md"
      >
        <div className="space-y-4 text-sm">
          <Alert tone="danger">
            Tindakan ini akan menonaktifkan dan menyembunyikan <strong>{produkTerjual.length} produk</strong> dari daftar operasional (soft delete). Riwayat transaksi, kasbon, dan piutang <strong>TIDAK</strong> terhapus.
          </Alert>

          <div className="space-y-2 rounded-xl border border-app-border p-3">
            <p className="font-medium text-app-text">1. Unduh Backup (.xlsx) Wajib</p>
            <p className="text-xs text-app-muted">
              Backup ini dapat di-import kembali untuk memulihkan produk.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={resetBackupBusy}
              onClick={() => void handleResetBackupDownload()}
              leftIcon={<FileDown className="h-4 w-4" />}
            >
              {resetBackupDone ? "Backup .xlsx Sudah Diunduh" : "Unduh Backup .xlsx"}
            </Button>
          </div>

          <Checkbox
            label="File backup sudah tersimpan"
            checked={resetChecked}
            disabled={!resetBackupDone || resetBusy}
            onChange={(e) => setResetChecked(e.target.checked)}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-app-text">
              3. Ketik persis: <strong className="font-mono-label">Reset Data Produk</strong>
            </label>
            <Input
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Reset Data Produk"
              disabled={!resetBackupDone || !resetChecked || resetBusy}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <CancelButton onClick={() => setResetOpen(false)} disabled={resetBusy} />
            <Button
              type="button"
              variant="danger"
              loading={resetBusy}
              disabled={!resetBackupDone || !resetChecked || resetConfirmText !== "Reset Data Produk"}
              onClick={() => void handleResetAllConfirm()}
            >
              Reset Data Produk
            </Button>
          </div>
        </div>
      </Modal>

      <EksporPdfProdukModal
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        allRows={groups.flatMap((g) => (g.varian.length > 0 ? g.varian : [g.induk]))}
        kategoriOptions={kategoriNama}
      />

      <Modal
        open={Boolean(unknownBarcode)}
        onClose={() => {
          if (assignBusyId) return;
          setUnknownBarcode(null);
          setAssignMode(false);
          setAssignSearch("");
        }}
        title={
          assignMode
            ? "Pilih Produk untuk Diganti Barcode"
            : "Produk belum ada di daftar harga"
        }
        size="md"
      >
        {unknownBarcode && !assignMode && (
          <div className="space-y-4">
            <div className="space-y-1 text-sm text-app-text">
              <p>
                Produk belum ada di daftar harga, silakan masukkan produk.
              </p>
              <p className="text-xs text-app-muted">
                Barcode:{" "}
                <strong className="font-mono-label text-app-text">
                  {unknownBarcode}
                </strong>
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {canUpdate && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    setAssignSearch("");
                    setAssignMode(true);
                  }}
                >
                  Tambahkan ke daftar produk yang sudah ada
                </Button>
              )}
              {canCreate && (
                <Button
                  type="button"
                  className="w-full justify-start"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => openCreateWithBarcode(unknownBarcode)}
                >
                  Tambahkan Produk Baru
                </Button>
              )}
            </div>
          </div>
        )}

        {unknownBarcode && assignMode && (
          <div className="space-y-3">
            <p className="text-xs text-app-muted">
              Barcode baru:{" "}
              <strong className="font-mono-label text-app-text">
                {unknownBarcode}
              </strong>
            </p>
            <input
              type="text"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder="Cari nama produk..."
              className="w-full rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-text outline-none focus:border-app-primary"
              autoFocus
            />
            <div className="max-h-72 divide-y divide-app-border overflow-y-auto rounded-lg border border-app-border">
              {produkTerjual
                .filter((p) => {
                  const q = assignSearch.trim().toLowerCase();
                  if (!q) return true;
                  return [p.nama, p.barcode ?? "", p.kategori]
                    .some((s) => s.toLowerCase().includes(q));
                })
                .slice(0, 30)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={Boolean(assignBusyId)}
                    onClick={() =>
                      void handleAssignBarcodeToProduk(p, unknownBarcode)
                    }
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-app-hover disabled:opacity-60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-app-text">
                        {p.nama}
                      </p>
                      <p className="truncate text-xs text-app-muted">
                        {p.barcode ? (
                          <span className="font-mono-label">{p.barcode}</span>
                        ) : (
                          <span className="italic">Tanpa Barcode</span>
                        )}
                        {" · "}
                        {p.kategori}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-app-muted">
                      {assignBusyId === p.id ? "Menyimpan..." : p.satuan}
                    </span>
                  </button>
                ))}
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignMode(false)}
                disabled={Boolean(assignBusyId)}
              >
                Kembali
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <RemoteScannerModal
        open={remoteModalOpen}
        mode="produk"
        sessionCode={remoteSessionCode}
        expiresAt={remoteExpiresAt}
        receivedCount={remoteScanCount}
        creating={remoteCreating}
        onClose={() => setRemoteModalOpen(false)}
        onCreateSession={createRemoteSession}
        onSwitchDevice={switchRemoteDevice}
        onDisconnect={disconnectRemoteSession}
      />

      <ScannerDrawer
        open={scannerOpen}
        produkList={produkTerjual}
        onClose={() => setScannerOpen(false)}
        onAddToCart={(p) => {
          setQuery(p.barcode || p.sku || p.nama);
          setScannerOpen(false);
        }}
        onProdukUpdated={() => reload(true)}
      />
    </>
  );
}