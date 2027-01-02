import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, Plus, Save, ScanLine, Search, Trash2, X } from "lucide-react";
import { ambilKatalogPos, cariKandidatBarcode } from "@/features/produk/service";
import { daftarSatuanJual } from "@/features/produk/utils";
import { ScannerDrawer } from "@/features/transaksi/components/scanner/ScannerDrawer";
import { formatRupiah } from "@/lib/format";
import { normalisasiBarcode } from "@/lib/barcode";
import { cn } from "@/lib/cn";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useToast } from "@/hooks/useToast";
import { playPosSound } from "@/stores/sound.store";
import { useAuthStore } from "@/stores/auth.store";
import { formatTeleponLokal } from "@/features/pelanggan";
import { pelangganApi } from "@/features/pelanggan/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import { Spinner } from "@/components/ui/Spinner";
import { Pelanggan, Produk, SatuanJual } from "@/types";
import { piutangApi, type CreateKasbonPayload } from "../api";
import { addKasbonSchema } from "../schemas";

interface AddKasbonFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** Diisi dari halaman detail piutang: pelanggan langsung terpilih. */
  defaultPelangganId?: string;
  /**
   * Mode halaman owner: tanpa sesi kasir. Pelanggan dimuat dan kasbon disimpan
   * lewat API owner, dan pencarian produk katalog disembunyikan.
   */
  owner?: {
    muatPelanggan: () => Promise<Pelanggan[]>;
    simpan: (payload: CreateKasbonPayload) => Promise<unknown>;
  };
}

/** Pelanggan dari /pelanggan, dengan daftar anggota keluarga/karyawan (jika ada). */
type PelangganDenganAnggota = Pelanggan & {
  anggota?: { id: string; nama: string }[] | null;
};

interface Row {
  key: string;
  /** Diisi untuk baris yang berasal dari master produk. */
  produkId?: string;
  namaItem: string;
  qty: string;
  satuan: string;
  satuanJualId?: string;
  faktorKonversi?: number;
  harga: string; // angka mentah, mis. "24000"
  /** Stok master saat baris ditambahkan, untuk peringatan qty berlebih. */
  stok?: number;
  /** Manual = isian bebas, bukan produk master. */
  manual: boolean;
}

// Lebar kolom (total 12). Drawer sempit, jadi layout selalu ringkas:
// nama 1 baris penuh, sisanya sebaris di bawahnya.
const COL = {
  nama: "col-span-12",
  qty: "col-span-3",
  satuan: "col-span-4",
  harga: "col-span-4",
  aksi: "col-span-1 flex items-end justify-end",
};

let rowSeq = 0;
const newRow = (init?: Partial<Row>): Row => ({
  key: `row-${++rowSeq}`,
  namaItem: "",
  qty: "1",
  satuan: "pcs",
  harga: "",
  manual: true,
  ...init,
});

/** "24000" -> "24.000" (tampilan). Hanya digit yang diambil. */
/** "24.000" -> "24000" (disimpan di state) */

/** Field yang hanya ditampilkan: tidak bisa diklik, difokus, atau diketik. */
const LOCKED_INPUT = "cursor-not-allowed select-none caret-transparent";

/** Nilai khusus di dropdown pengambil: ketik nama sendiri. */
const PENGAMBIL_MANUAL = "__manual__";

const isRowEmpty = (r: Row) => !r.namaItem.trim() && !r.harga.trim();

/** Satuan dasar & satuan besar produk untuk label stok ringkas. */
const labelStokProduk = (p: Produk) => {
  const units = daftarSatuanJual(p);
  const base = units.find((u) => u.isDasar) ?? units[0];
  const baseNama = base?.nama || p.satuan || "pcs";
  const stok = p.stok ?? 0;
  const besar = units
    .filter((u) => u.faktorKonversi > 1)
    .sort((a, b) => b.faktorKonversi - a.faktorKonversi)[0];
  if (!besar) return `Stok ${stok} ${baseNama}`;
  return `Stok ${stok} ${baseNama} (setara ${Math.floor(stok / besar.faktorKonversi)} ${besar.nama})`;
};

/** Pencarian multi-kata tanpa peka huruf besar/kecil dan aksen. */
const normalizeText = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const buildMatcher = (rawQuery: string) => {
  const tokens = normalizeText(rawQuery).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  return (p: Produk) => {
    const text = normalizeText(
      `${p.nama} ${p.sku ?? ""} ${p.barcode ?? ""}`
    );
    return tokens.every((t) => text.includes(t));
  };
};

/* ---------------------------------------------------------------------------
 * Tanggal & jam kasbon (WIB)
 * Tanggal dan jam disimpan terpisah (input date + input time), lalu digabung
 * jadi ISO UTC saat simpan.
 * ------------------------------------------------------------------------- */

/** WIB = UTC+7 tanpa DST; tanggal dan jam dibaca sebagai waktu WIB. */
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MAX_FUTURE_MS = 5 * 60 * 1000;

/** Waktu sekarang di WIB, dipecah: { tanggal: "2026-12-19", jam: "09:39" }. */
const nowWibParts = (date = new Date()) => {
  const [tanggal, jam] = new Date(date.getTime() + WIB_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .split("T");
  return { tanggal, jam };
};

/** Tanggal (yyyy-mm-dd) + jam (HH:mm) WIB -> ISO UTC. */
const wibPartsToUtcIso = (tanggal: string, jam: string): string | null => {
  if (!tanggal || !jam) return null;
  const date = new Date(`${tanggal}T${jam}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

/** Nama hari dari tanggal WIB, mis. "Sabtu". */
const namaHari = (tanggal: string): string => {
  if (!tanggal) return "";
  const date = new Date(`${tanggal}T12:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", { weekday: "long", timeZone: "Asia/Jakarta" });
};

const validateTanggalJam = (
  tanggal: string,
  jam: string
): { tanggal?: string; jam?: string } => {
  if (!tanggal) return { tanggal: "Tanggal wajib diisi." };
  if (!jam) return { jam: "Jam wajib diisi." };
  const iso = wibPartsToUtcIso(tanggal, jam);
  if (!iso) return { tanggal: "Format tanggal atau jam tidak valid." };
  if (new Date(iso).getTime() > Date.now() + MAX_FUTURE_MS) {
    return { jam: "Tanggal & jam tidak boleh lebih dari 5 menit di masa depan." };
  }
  return {};
};

/** Cocokkan barcode/SKU persis (fisik scanner maupun pilihan manual). */
const cariProdukPersis = (daftar: readonly Produk[], raw: string) => {
  const kode = normalisasiBarcode(raw);
  const teks = raw.trim().toLowerCase();
  if (!kode && !teks) return undefined;
  return daftar.find((p) => {
    if (p.barcode && normalisasiBarcode(p.barcode) === kode) return true;
    if (p.sku && p.sku.trim().toLowerCase() === teks) return true;
    return (p.satuanJual ?? []).some(
      (s) => s.barcode && normalisasiBarcode(s.barcode) === kode
    );
  });
};

/** Daftar saran produk master, dipakai pencarian utama dan baris manual. */
function ProdukSaranList({
  id,
  label,
  results,
  activeIndex,
  onPick,
  onHover,
  manualText,
  onUseManual,
  className,
}: {
  id: string;
  label: string;
  results: Produk[];
  activeIndex: number;
  onPick: (p: Produk) => void;
  onHover: (index: number) => void;
  manualText?: string;
  onUseManual?: () => void;
  className?: string;
}) {
  const aktifIndex = activeIndex >= 0 ? Math.min(activeIndex, Math.max(results.length - 1, 0)) : -1;
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={label}
      className={cn(
        "max-h-48 overflow-y-auto rounded-xl border border-app-border bg-app-surface shadow-sm",
        className
      )}
    >
      {manualText && onUseManual && (
        <li className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-app-border bg-app-surface px-3 py-2 text-xs">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onUseManual}
            className="min-w-0 flex-1 truncate text-left font-medium text-app-primary"
          >
            Pakai manual: &ldquo;{manualText}&rdquo;
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onUseManual}
            className="shrink-0 text-app-muted hover:text-app-text"
          >
            Tutup
          </button>
        </li>
      )}
      {results.map((p, index) => {
        const aktif = index === aktifIndex;
        const habis = p.stok <= 0;
        const baseUnit = daftarSatuanJual(p).find((u) => u.isDasar);
        return (
          <li key={p.id} role="option" aria-selected={aktif}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(p)}
              onMouseEnter={() => onHover(index)}
              className={cn(
                "flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors",
                aktif ? "bg-app-primary/10" : "hover:bg-app-border/40"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-app-text">
                  {p.nama}
                </span>
                <span className="mt-0.5 block truncate text-xs text-app-muted">
                  {p.sku ? `${p.sku} · ` : ""}
                  {labelStokProduk(p)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-semibold tabular-nums text-app-text">
                  {formatRupiah(baseUnit?.hargaJual ?? p.hargaJual ?? 0)}
                </span>
                {habis && <Badge tone="danger">Stok habis</Badge>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Label kecil di atas input setiap kolom baris (drawer sempit, tanpa header kolom). */
const MobileLabel = ({ children }: { children: string }) => (
  <span className="mb-1 block text-xs text-app-muted">{children}</span>
);

export function AddKasbonForm({
  open,
  onClose,
  onSuccess,
  defaultPelangganId,
  owner,
}: AddKasbonFormProps) {
  const uid = useId();
  const formId = `${uid}-kasbon-form`;
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const ownerMode = Boolean(owner);
  const kasir = user?.nama ?? "";
  const canUpdateHarga = hasPermission(user, PERMISSIONS.hargaUpdate);
  const [pelanggan, setPelanggan] = useState<PelangganDenganAnggota[]>([]);
  const [produkMaster, setProdukMaster] = useState<Produk[]>([]);
  const [produkLoading, setProdukLoading] = useState(false);
  const [produkError, setProdukError] = useState<string | null>(null);

  const [pelangganId, setPelangganId] = useState("");
  const [namaPengambil, setNamaPengambil] = useState("");
  // true = pengguna memilih "Lainnya (ketik manual)" di dropdown pengambil.
  const [pengambilManual, setPengambilManual] = useState(false);
  const [catatan, setCatatan] = useState("");
  const [tanggalMode, setTanggalMode] = useState<"auto" | "manual">("auto");
  // Tanggal (yyyy-mm-dd) dan jam (HH:mm) dipisah agar bisa diisi sendiri-sendiri.
  const [tanggalDate, setTanggalDate] = useState("");
  const [tanggalJam, setTanggalJam] = useState("");
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [rowSuggestKey, setRowSuggestKey] = useState<string | null>(null);
  const [rowActiveIndex, setRowActiveIndex] = useState(0);
  const [rowSuggestDismissed, setRowSuggestDismissed] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [loading, setLoading] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const namaRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const muatProduk = useCallback(async () => {
    setProdukLoading(true);
    setProdukError(null);
    try {
      const daftar = await ambilKatalogPos();
      setProdukMaster(daftar);
    } catch (err) {
      setProdukMaster([]);
      setProdukError(
        err instanceof Error ? err.message : "Gagal memuat daftar produk."
      );
    } finally {
      setProdukLoading(false);
    }
  }, []);

  const setWaktuSekarang = useCallback(() => {
    const { tanggal, jam } = nowWibParts();
    setTanggalDate(tanggal);
    setTanggalJam(jam);
  }, []);

  // Reset form + muat data tiap kali dibuka.
  // Dari halaman detail piutang, pelanggan langsung terisi (defaultPelangganId).
  useEffect(() => {
    if (!open) return;
    setPelangganId(defaultPelangganId ?? "");
    setCatatan("");
    setSearch("");
    setActiveIndex(0);
    setResultDismissed(false);
    setNotFoundCode(null);
    setRowSuggestKey(null);
    setRowActiveIndex(-1);
    setRowSuggestDismissed(false);
    setScannerOpen(false);
    setRows([newRow()]);
    setTanggalMode("auto");
    setWaktuSekarang();

    if (owner) {
      owner.muatPelanggan().then(setPelanggan).catch(() => {});
    } else {
      pelangganApi.list().then(setPelanggan).catch(() => {});
      void muatProduk();
    }
  }, [open, defaultPelangganId, muatProduk, setWaktuSekarang, owner]);

  // Jam realtime hanya berjalan selama mode otomatis dan drawer terbuka.
  useEffect(() => {
    if (!open || tanggalMode !== "auto") return;
    setWaktuSekarang();
    const id = window.setInterval(setWaktuSekarang, 1000);
    return () => window.clearInterval(id);
  }, [open, tanggalMode, setWaktuSekarang]);

  const tanggalErrors = useMemo(
    () => validateTanggalJam(tanggalDate, tanggalJam),
    [tanggalDate, tanggalJam]
  );
  const tanggalError = tanggalErrors.tanggal ?? tanggalErrors.jam ?? null;
  const hariLabel = useMemo(() => namaHari(tanggalDate), [tanggalDate]);

  const pelangganOptions = useMemo(
    () =>
      pelanggan.map((p) => ({
        value: p.id,
        label: p.nama,
        description: p.telepon ? formatTeleponLokal(p.telepon) : undefined,
      })),
    [pelanggan]
  );

  /* Pelanggan terkunci saat dibuka dari halaman detail piutang */
  const terkunci = Boolean(defaultPelangganId);

  const pelangganTerpilih = useMemo(
    () => pelanggan.find((p) => p.id === defaultPelangganId),
    [pelanggan, defaultPelangganId]
  );

  /* Pelanggan yang sedang dipakai form: terkunci (detail piutang) atau dipilih di dropdown */
  const pelangganAktif = useMemo(
    () => pelanggan.find((p) => p.id === (terkunci ? defaultPelangganId : pelangganId)),
    [pelanggan, terkunci, defaultPelangganId, pelangganId]
  );

  const anggota = useMemo(
    () => (pelangganAktif?.anggota ?? []).filter((a) => a.nama?.trim()),
    [pelangganAktif]
  );
  const punyaAnggota = anggota.length > 0;

  /* Pilihan pengambil: pelanggan sendiri + anggotanya + opsi ketik manual */
  const pengambilOptions = useMemo(
    () =>
      pelangganAktif
        ? [
            { value: pelangganAktif.nama, label: pelangganAktif.nama, description: "Pelanggan" },
            ...anggota.map((a) => ({ value: a.nama, label: a.nama, description: "Anggota" })),
            { value: PENGAMBIL_MANUAL, label: "Lainnya (ketik manual)" },
          ]
        : [],
    [pelangganAktif, anggota]
  );

  /* Dropdown pengambil aktif hanya jika ada anggota; input teks hanya jika
     tanpa anggota atau saat "Lainnya" dipilih. Tidak pernah tampil dobel. */
  const tampilDropdownPengambil = punyaAnggota;
  const tampilInputPengambil = !punyaAnggota || pengambilManual;

  // Ganti pelanggan -> pengambil kembali ke nama pelanggan itu sendiri.
  // Tanpa anggota, pengambil selalu pelanggan itu sendiri.
  // Juga dijalankan ulang tiap form dibuka, supaya isian lama tidak tertinggal.
  const pelangganAktifId = pelangganAktif?.id ?? "";
  const pelangganAktifNama = pelangganAktif?.nama ?? "";
  useEffect(() => {
    if (open) {
      setNamaPengambil(pelangganAktifNama);
      setPengambilManual(false);
    }
  }, [open, pelangganAktifId, pelangganAktifNama]);

  const filledRows = useMemo(() => rows.filter((r) => !isRowEmpty(r)), [rows]);

  const total = useMemo(
    () =>
      filledRows.reduce(
        (sum, r) => sum + (Number(r.qty) || 0) * (Number(r.harga) || 0),
        0
      ),
    [filledRows]
  );
  const totalBarang = useMemo(
    () => filledRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    [filledRows]
  );

  const semuaBarisValid = useMemo(
    () =>
      rows.length > 0 &&
      rows.every((r) => {
        if (r.namaItem.trim().length === 0 || Number(r.qty) <= 0) return false;
        if (!r.produkId || r.stok === undefined) return true;
        return (Number(r.qty) || 0) * (r.faktorKonversi ?? 1) <= r.stok;
      }),
    [rows]
  );

  const searchResults = useMemo(() => {
    const matcher = buildMatcher(search);
    if (!matcher) return [];
    return produkMaster.filter(matcher).slice(0, 8);
  }, [produkMaster, search]);

  const exactBarcode = useMemo(
    () => cariProdukPersis(produkMaster, search),
    [produkMaster, search]
  );

  const tampilHasil =
    search.trim().length > 0 &&
    !exactBarcode &&
    !resultDismissed &&
    !produkLoading &&
    !produkError &&
    searchResults.length > 0;

  const updateRow = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) =>
    setRows((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length ? next : [newRow()];
    });

  const addRow = () => {
    const row = newRow();
    setRows((prev) => [...prev, row]);
    setTimeout(() => namaRefs.current[row.key]?.focus(), 0);
  };

  const addProduk = (p: Produk, unit?: SatuanJual) => {
    const units = daftarSatuanJual(p);
    const base = unit ?? units.find((u) => u.isDasar) ?? units[0];
    const harga = String(base?.hargaJual ?? p.hargaJual ?? 0);
    const satuan = base?.nama || p.satuan || "pcs";
    setRows((prev) => {
      // Produk yang sama -> tambah qty, jangan buat baris baru.
      const exist = prev.find((r) => r.produkId === p.id && r.satuanJualId === (base?.id || undefined));
      if (exist) {
        return prev.map((r) =>
          r.key === exist.key
            ? { ...r, qty: String((Number(r.qty) || 0) + 1) }
            : r
        );
      }
      const row = newRow({
        produkId: p.id,
        namaItem: p.nama,
        harga,
        satuan,
        satuanJualId: base?.id || undefined,
        faktorKonversi: base?.faktorKonversi ?? 1,
        stok: p.stok,
        manual: false,
      });
      // Ganti baris kosong pertama kalau ada
      const emptyIdx = prev.findIndex(
        (r) => !r.produkId && !r.namaItem.trim() && !r.harga.trim()
      );
      if (emptyIdx >= 0) {
        const copy = [...prev];
        copy[emptyIdx] = row;
        return copy;
      }
      return [...prev, row];
    });
    setSearch("");
    setNotFoundCode(null);
    setResultDismissed(false);
    setActiveIndex(0);
    searchRef.current?.focus();
  };

  const scanHandler = useRef<(code: string) => void>(() => {});
  scanHandler.current = (code) => {
    const candidates = cariKandidatBarcode(produkMaster, code);
    if (candidates.length === 1) addProduk(candidates[0].produk, candidates[0].satuan);
  };
  useEffect(() => {
    if (!search.trim() || cariKandidatBarcode(produkMaster, search).length !== 1) return;
    const timer = window.setTimeout(() => scanHandler.current(search), 180);
    return () => window.clearTimeout(timer);
  }, [search, produkMaster]);

  const onSearchChange = (value: string) => {
    setSearch(value);
    setActiveIndex(0);
    setResultDismissed(false);
    setNotFoundCode(null);
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setResultDismissed(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (searchResults.length === 0) return;
      setResultDismissed(false);
      setActiveIndex((i) => (i + 1) % searchResults.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (searchResults.length === 0) return;
      setResultDismissed(false);
      setActiveIndex((i) => (i - 1 + searchResults.length) % searchResults.length);
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const raw = search.trim();
    if (!raw) return;

    // Scanner fisik mengirim barcode + Enter: cocokkan barcode/SKU persis dulu.
    const candidates = cariKandidatBarcode(produkMaster, raw);
    if (candidates.length === 1) {
      playPosSound("scan");
      addProduk(candidates[0].produk, candidates[0].satuan);
      return;
    }
    const exact = exactBarcode;
    if (exact) {
      playPosSound("scan");
      addProduk(exact);
      return;
    }
    const pick =
      !resultDismissed
        ? searchResults[Math.min(activeIndex, searchResults.length - 1)] ??
          searchResults[0]
        : undefined;
    if (pick) {
      playPosSound("product");
      addProduk(pick);
      return;
    }
    const kode = normalisasiBarcode(raw) || raw;
    playPosSound("warning");
    toast.error(`Produk dengan barcode ${kode} tidak ditemukan`);
    setNotFoundCode(raw);
  };

  const rowSuggestRow = useMemo(
    () => (rowSuggestKey ? rows.find((r) => r.key === rowSuggestKey) : undefined),
    [rowSuggestKey, rows]
  );

  const rowSuggestResults = useMemo(() => {
    if (!rowSuggestKey || rowSuggestDismissed || !rowSuggestRow) return [];
    const matcher = buildMatcher(rowSuggestRow.namaItem);
    if (!matcher) return [];
    return produkMaster.filter(matcher).slice(0, 8);
  }, [rowSuggestKey, rowSuggestDismissed, rowSuggestRow, produkMaster]);

  const rowExactBarcode = useMemo(
    () =>
      rowSuggestRow
        ? cariProdukPersis(produkMaster, rowSuggestRow.namaItem)
        : undefined,
    [rowSuggestRow, produkMaster]
  );

  const tampilSaranBaris =
    Boolean(rowSuggestKey) &&
    Boolean(rowSuggestRow?.namaItem.trim()) &&
    !rowExactBarcode &&
    !rowSuggestDismissed &&
    !produkLoading &&
    !produkError &&
    rowSuggestResults.length > 0;

  const onRowNameChange = (row: Row, value: string) => {
    if (row.produkId) {
      // Nama diubah setelah memilih produk: lepas data produk, baris jadi manual.
      updateRow(row.key, {
        namaItem: value,
        produkId: undefined,
        satuanJualId: undefined,
        faktorKonversi: undefined,
        stok: undefined,
        manual: true,
      });
    } else {
      updateRow(row.key, { namaItem: value });
    }
    setRowSuggestKey(row.key);
    setRowActiveIndex(-1);
    setRowSuggestDismissed(false);
  };

  const onRowSatuanChange = (row: Row, value: string) => {
    const produk = row.produkId
      ? produkMaster.find((p) => p.id === row.produkId)
      : undefined;
    if (!produk) return;
    const units = daftarSatuanJual(produk);
    const unit = units.find((u) => (u.id || `nama:${u.nama}`) === value);
    if (!unit) return;
    updateRow(row.key, {
      satuan: unit.nama,
      satuanJualId: unit.id || undefined,
      faktorKonversi: unit.faktorKonversi,
      harga: String(unit.hargaJual),
    });
  };

  /** Ubah baris manual menjadi baris produk master (qty dipertahankan). */
  const pilihProdukKeBaris = (rowKey: string, p: Produk) => {
    const units = daftarSatuanJual(p);
    const base = units.find((u) => u.isDasar) ?? units[0];
    setRows((prev) => {
      const current = prev.find((r) => r.key === rowKey);
      const qtyBaris = Math.max(Number(current?.qty) || 1, 1);
      const exist = prev.find((r) => r.key !== rowKey && r.produkId === p.id);
      if (exist) {
        return prev
          .filter((r) => r.key !== rowKey)
          .map((r) =>
            r.key === exist.key
              ? { ...r, qty: String((Number(r.qty) || 0) + qtyBaris) }
              : r
          );
      }
      return prev.map((r) =>
        r.key === rowKey
          ? {
              ...r,
              produkId: p.id,
              namaItem: p.nama,
              harga: String(base?.hargaJual ?? p.hargaJual ?? 0),
              satuan: base?.nama || p.satuan || "pcs",
              satuanJualId: base?.id || undefined,
              faktorKonversi: base?.faktorKonversi ?? 1,
              stok: p.stok,
              manual: false,
            }
          : r
      );
    });
    setRowSuggestKey(null);
    setRowActiveIndex(-1);
    setRowSuggestDismissed(false);
  };

  const onRowNameKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    row: Row
  ) => {
    const saran =
      rowSuggestKey === row.key && !rowSuggestDismissed ? rowSuggestResults : [];

    if (e.key === "Escape") {
      if (rowSuggestKey === row.key) {
        e.preventDefault();
        setRowSuggestDismissed(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      if (saran.length === 0) return;
      e.preventDefault();
      setRowSuggestDismissed(false);
      setRowActiveIndex((i) => (i + 1) % saran.length);
      return;
    }
    if (e.key === "ArrowUp") {
      if (saran.length === 0) return;
      e.preventDefault();
      setRowSuggestDismissed(false);
      setRowActiveIndex((i) => (i - 1 + saran.length) % saran.length);
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const raw = row.namaItem.trim();
    if (!raw) return;
    const exact = cariProdukPersis(produkMaster, raw);
    if (exact && rowActiveIndex < 0) {
      pilihProdukKeBaris(row.key, exact);
      return;
    }
    if (rowActiveIndex >= 0 && saran[rowActiveIndex]) {
      pilihProdukKeBaris(row.key, saran[rowActiveIndex]);
      return;
    }
    // Tidak memilih saran otomatis agar ketikan manual tidak tertimpa.
    setRowSuggestDismissed(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (tanggalError) {
      toast.error(tanggalError);
      return;
    }
    const tanggalIso = wibPartsToUtcIso(tanggalDate, tanggalJam);
    if (!tanggalIso) {
      toast.error("Tanggal & jam tidak valid");
      return;
    }
    if (!semuaBarisValid) {
      toast.error("Lengkapi nama barang dan qty setiap baris");
      return;
    }

    const parsed = addKasbonSchema.safeParse({
      // Saat terkunci, selalu pakai pelanggan dari halaman detail
      pelangganId: terkunci ? defaultPelangganId : pelangganId,
      namaPengambil,
      diambilOleh: namaPengambil,
      catatan: catatan || undefined,
      tanggal: tanggalIso,
      items: rows.map((r) => ({
        produkId: r.produkId,
        namaItem: r.namaItem,
        qty: r.qty,
        satuan: r.satuan,
        satuanJualId: r.produkId ? r.satuanJualId : undefined,
        harga: r.harga,
      })),
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Input tidak valid");
      return;
    }

    const d = parsed.data;
    setLoading(true);
    try {
      const payload: CreateKasbonPayload = {
        pelangganId: d.pelangganId,
        namaPengambil: d.namaPengambil,
        diambilOleh: d.namaPengambil,
        catatan: d.catatan,
        tanggal: d.tanggal,
        items: d.items.map((i) => ({
          produkId: i.produkId,
          namaItem: i.namaItem,
          qty: i.qty,
          satuan: i.satuan,
          satuanJualId: i.satuanJualId,
          harga: i.harga,
        })),
      };

      if (owner) {
        await owner.simpan(payload);
      } else {
        await piutangApi.createKasbon(payload);
        playPosSound("payment");
      }
      toast.success("Kasbon berhasil ditambahkan");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambah kasbon");
    } finally {
      setLoading(false);
    }
  };

  const footer = (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 sm:mb-4">
        <span className="text-sm text-app-muted sm:text-base">
          Total Belanja Kasbon{" "}
          <span className="text-xs sm:text-sm">({totalBarang} barang)</span>
        </span>
        <span className="text-xl font-bold sm:text-2xl">{formatRupiah(total)}</span>
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Button
          type="button"
          variant="outline"
          fullWidth
          leftIcon={<X size={18} />}
          onClick={onClose}
          disabled={loading}
        >
          Batal
        </Button>
        <Button
          type="submit"
          form={formId}
          fullWidth
          leftIcon={<Save size={18} />}
          loading={loading}
          loadingLabel="Menyimpan"
          disabled={!semuaBarisValid || Boolean(tanggalError)}
        >
          Simpan
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <SliderDrawer
        open={open}
        onClose={onClose}
        title="Tambah Kasbon Manual"
        description={
          pelangganTerpilih
            ? `Catat kasbon baru untuk ${pelangganTerpilih.nama}`
            : "Pilih pelanggan untuk mencatat kasbon baru"
        }
        footer={footer}
      >
        <form id={formId} onSubmit={submit} noValidate className="space-y-4 sm:space-y-5">
          <Field label="Pelanggan" htmlFor={`${uid}-pelanggan`} required>
            {terkunci ? (
              // Dari halaman detail piutang: pelanggan terkunci, tidak bisa diganti
              // (gaya sama dengan field Kasir yang read-only).
              <Input
                id={`${uid}-pelanggan`}
                variant="underline"
                type="text"
                value={
                  pelangganTerpilih
                    ? pelangganTerpilih.telepon
                      ? `${pelangganTerpilih.nama} · ${formatTeleponLokal(pelangganTerpilih.telepon)}`
                      : pelangganTerpilih.nama
                    : "Memuat pelanggan..."
                }
                readOnly
                disabled
                tabIndex={-1}
                className={LOCKED_INPUT}
              />
            ) : (
              <Dropdown
                id={`${uid}-pelanggan`}
                variant="underline"
                searchable
                searchPlaceholder="Cari pelanggan..."
                emptyText="Pelanggan tidak ditemukan"
                placeholder="-- Pilih Pelanggan --"
                value={pelangganId}
                onChange={setPelangganId}
                options={pelangganOptions}
              />
            )}
          </Field>

          {/* Hari & Tanggal | Jam: satu baris, label sejajar */}
          <div>
            <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4 sm:gap-6 [&>*]:min-w-0">
              <Field
                label="Hari & Tanggal"
                htmlFor={`${uid}-tanggal`}
                error={tanggalErrors.tanggal}
                required
              >
                <div className="flex items-end gap-2">
                  <span
                    aria-label="Hari"
                    className="flex h-10 w-14 shrink-0 items-center border-b border-app-border text-sm text-app-text"
                  >
                    {hariLabel || "-"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Input
                      id={`${uid}-tanggal`}
                      variant="underline"
                      type="date"
                      value={tanggalDate}
                      onChange={(e) => {
                        setTanggalMode("manual");
                        setTanggalDate(e.target.value);
                      }}
                      invalid={Boolean(tanggalErrors.tanggal)}
                      aria-label="Tanggal kasbon"
                    />
                  </div>
                </div>
              </Field>

              <Field
                label="Jam"
                htmlFor={`${uid}-jam`}
                error={tanggalErrors.jam}
                required
              >
                <Input
                  id={`${uid}-jam`}
                  variant="underline"
                  type="time"
                  value={tanggalJam}
                  onChange={(e) => {
                    setTanggalMode("manual");
                    setTanggalJam(e.target.value);
                  }}
                  invalid={Boolean(tanggalErrors.jam)}
                  aria-label="Jam kasbon"
                />
              </Field>
            </div>

            {/* Tombol kembali ke waktu realtime: hanya saat diatur manual */}
            {tanggalMode === "manual" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 whitespace-nowrap"
                onClick={() => {
                  setWaktuSekarang();
                  setTanggalMode("auto");
                }}
              >
                Gunakan waktu sekarang
              </Button>
            )}
          </div>

          {/* Pengambil & kasir: bertumpuk di HP, berdampingan mulai sm */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 [&>*]:min-w-0">
            <Field
              label="Nama yang mengambil"
              htmlFor={
                tampilInputPengambil
                  ? `${uid}-pengambil`
                  : `${uid}-pengambil-pilihan`
              }
              required
            >
              <div className="space-y-2">
                {tampilDropdownPengambil && (
                  <Dropdown
                    id={`${uid}-pengambil-pilihan`}
                    variant="underline"
                    placeholder="Pilih pelanggan atau anggota"
                    value={pengambilManual ? PENGAMBIL_MANUAL : namaPengambil}
                    onChange={(v) => {
                      if (v === PENGAMBIL_MANUAL) {
                        setPengambilManual(true);
                        setNamaPengambil("");
                      } else {
                        setPengambilManual(false);
                        setNamaPengambil(v);
                      }
                    }}
                    options={pengambilOptions}
                    aria-label="Pilihan nama pengambil"
                  />
                )}
                {tampilInputPengambil && (
                  <Input
                    id={`${uid}-pengambil`}
                    variant="underline"
                    value={namaPengambil}
                    onChange={(e) => setNamaPengambil(e.target.value)}
                    maxLength={100}
                    autoFocus={pengambilManual}
                    placeholder={
                      pelangganAktif ? "Nama pengambil barang" : "Pilih pelanggan dulu"
                    }
                  />
                )}
              </div>
            </Field>
            {!ownerMode && (
              <Field label="Kasir" htmlFor={`${uid}-kasir`}>
                <Input
                  id={`${uid}-kasir`}
                  variant="underline"
                  type="text"
                  value={kasir}
                  readOnly
                  disabled
                  tabIndex={-1}
                  className={LOCKED_INPUT}
                />
              </Field>
            )}
          </div>

          <Field label="Catatan (Opsional)" htmlFor={`${uid}-catatan`}>
            <Input
              id={`${uid}-catatan`}
              variant="underline"
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Titip ke anaknya, diambil sore hari"
            />
          </Field>

          {/* Cari produk. Di halaman owner tanpa sesi kasir, katalog tidak dimuat. */}
          {!ownerMode && (
            <div>
              <Input
                ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Cari produk / scan barcode"
              className="text-sm"
              aria-label="Cari produk"
              role="combobox"
              aria-expanded={tampilHasil}
              aria-controls={`${uid}-produk-hasil`}
              aria-autocomplete="list"
              leadingIcon={<Search className="h-4 w-4" />}
              trailingIcon={
                <button
                  type="button"
                  aria-label="Scan barcode dengan kamera"
                  onClick={() => setScannerOpen(true)}
                  disabled={produkLoading}
                  className="text-app-muted hover:text-app-text disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ScanLine className="h-4 w-4" />
                </button>
              }
            />

            {produkLoading && (
              <p className="mt-1.5 flex items-center gap-2 text-xs text-app-muted">
                <Spinner size={14} label="Memuat produk" /> Memuat produk...
              </p>
            )}

            {produkError && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
                <span>{produkError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void muatProduk()}
                >
                  Coba lagi
                </Button>
              </div>
            )}

            {!produkLoading &&
              !produkError &&
              search.trim().length > 0 &&
              !resultDismissed &&
              searchResults.length === 0 && (
                <p className="mt-1.5 text-xs text-app-muted">
                  Produk tidak ditemukan.
                </p>
              )}

            {tampilHasil && (
              <ProdukSaranList
                id={`${uid}-produk-hasil`}
                label="Hasil pencarian produk"
                results={searchResults}
                activeIndex={activeIndex}
                onPick={(p) => addProduk(p)}
                onHover={setActiveIndex}
                className="mt-2"
              />
            )}

            {notFoundCode && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
                <span>Produk dengan barcode {notFoundCode} tidak ditemukan.</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setNotFoundCode(null);
                    addRow();
                  }}
                >
                  Tambah baris manual
                </Button>
              </div>
            )}
            </div>
          )}

          {/* Daftar barang */}
          <section>
            <div className="flex items-center justify-between gap-3 border-b border-app-border pb-3">
              <div className="min-w-0">
                <h3 className="whitespace-nowrap text-base font-bold">
                  Daftar Barang ({filledRows.length})
                </h3>
                <p className="mt-0.5 hidden text-xs text-app-muted sm:block">
                  Enter di harga = baris baru
                </p>
              </div>
              {/* Desktop: tombol kecil di header */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus size={16} />}
                className="max-sm:hidden"
                onClick={addRow}
              >
                Tambah
              </Button>
            </div>

            <div className="divide-y divide-app-border">
              {rows.map((r) => {
                const qtyNum = Number(r.qty) || 0;
                const hargaNum = Number(r.harga) || 0;
                const subtotal = qtyNum * hargaNum;
                const dariMaster = Boolean(r.produkId);
                const produkBaris = dariMaster
                  ? produkMaster.find((p) => p.id === r.produkId)
                  : undefined;
                const unitsBaris = produkBaris
                  ? daftarSatuanJual(produkBaris)
                  : [];
                const baseNamaBaris =
                  unitsBaris.find((u) => u.isDasar)?.nama ||
                  produkBaris?.satuan ||
                  "pcs";
                const faktorBaris = r.faktorKonversi ?? 1;
                const qtyDasar = qtyNum * faktorBaris;
                const hargaTerkunci = dariMaster && !canUpdateHarga;
                const lewatStok =
                  dariMaster && r.stok !== undefined && qtyDasar > r.stok;
                return (
                  <div
                    key={r.key}
                    className="grid grid-cols-12 gap-x-2 gap-y-2 py-3"
                  >
                    <div className={`${COL.nama} min-w-0`}>
                      <MobileLabel>Nama barang</MobileLabel>
                      <div className="relative min-w-0">
                        <Input
                          ref={(el) => {
                            namaRefs.current[r.key] = el;
                          }}
                          variant="underline"
                          type="text"
                          value={r.namaItem}
                          onChange={(e) => onRowNameChange(r, e.target.value)}
                          onFocus={() => {
                            if (dariMaster) return;
                            setRowSuggestKey(r.key);
                            setRowActiveIndex(0);
                            setRowSuggestDismissed(false);
                          }}
                          onBlur={() => {
                            if (rowSuggestKey === r.key) {
                              setRowSuggestKey(null);
                            }
                          }}
                          onKeyDown={(e) => onRowNameKeyDown(e, r)}
                          placeholder="Nama barang..."
                          aria-label="Nama barang"
                          role="combobox"
                          aria-expanded={
                            rowSuggestKey === r.key && tampilSaranBaris
                          }
                          aria-controls={`${uid}-saran-${r.key}`}
                          aria-autocomplete="list"
                        />
                        {rowSuggestKey === r.key && tampilSaranBaris && (
                          <ProdukSaranList
                            id={`${uid}-saran-${r.key}`}
                            label="Saran produk"
                            results={rowSuggestResults}
                            activeIndex={rowActiveIndex}
                            onPick={(p) => pilihProdukKeBaris(r.key, p)}
                            onHover={setRowActiveIndex}
                            manualText={r.namaItem.trim()}
                            onUseManual={() => setRowSuggestDismissed(true)}
                            className="absolute left-0 top-full z-30 mt-1 w-full"
                          />
                        )}
                      </div>
                    </div>

                    <div className={`${COL.qty} min-w-0`}>
                      <MobileLabel>Qty</MobileLabel>
                      <Input
                        variant="underline"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={r.qty}
                        onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                        aria-label="Qty"
                      />
                      {lewatStok && (
                        <p className="mt-1 flex items-start gap-1 text-[11px] font-medium text-danger">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>
                            Stok tidak cukup: butuh {qtyDasar} {baseNamaBaris},
                            tersedia {r.stok}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className={`${COL.satuan} min-w-0`}>
                      <MobileLabel>Satuan</MobileLabel>
                      {dariMaster && unitsBaris.length > 0 ? (
                        <Dropdown
                          id={`${uid}-satuan-${r.key}`}
                          variant="underline"
                          value={r.satuanJualId || `nama:${r.satuan}`}
                          onChange={(value) => onRowSatuanChange(r, value)}
                          options={unitsBaris.map((u) => ({
                            value: u.id || `nama:${u.nama}`,
                            label:
                              u.faktorKonversi > 1
                                ? `${u.nama} (${u.faktorKonversi} ${baseNamaBaris})`
                                : u.nama,
                          }))}
                          aria-label="Satuan"
                        />
                      ) : (
                        <Input
                          variant="underline"
                          type="text"
                          value={r.satuan}
                          onChange={(e) => updateRow(r.key, { satuan: e.target.value })}
                          aria-label="Satuan"
                        />
                      )}
                    </div>

                    <div className={`${COL.harga} min-w-0`}>
                      <MobileLabel>Harga</MobileLabel>
                      <RupiahInput
                        variant="underline"
                        value={Number(r.harga) || 0}
                        onValueChange={(v) => {
                          if (!hargaTerkunci) updateRow(r.key, { harga: v ? String(v) : "" });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addRow();
                          }
                        }}
                        disabled={hargaTerkunci}
                        placeholder="0"
                        aria-label="Harga dalam rupiah"
                      />
                      {subtotal > 0 && qtyNum > 1 && (
                        <p className="mt-1 text-xs text-app-muted">
                          = {formatRupiah(subtotal)}
                        </p>
                      )}
                    </div>

                    <div className={COL.aksi}>
                      <button
                        type="button"
                        aria-label="Hapus baris"
                        onClick={() => removeRow(r.key)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-muted hover:bg-app-border/40 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* HP: tombol lebar penuh di bawah daftar, mudah dijangkau jempol */}
            <Button
              type="button"
              variant="outline"
              size="lg"
              fullWidth
              leftIcon={<Plus size={18} />}
              className="mt-3 sm:hidden"
              onClick={addRow}
            >
              Tambah Barang
            </Button>
          </section>
        </form>
      </SliderDrawer>

      <ScannerDrawer
        open={scannerOpen}
        produkList={produkMaster}
        onClose={() => setScannerOpen(false)}
        onAddToCart={(p, unit) => {
          addProduk(p, unit);
        }}
        onProdukUpdated={muatProduk}
        allowOutOfStock
        onNotFound={(code) => {
          setNotFoundCode(code);
          setSearch("");
          toast.error(`Produk dengan barcode ${code} tidak ditemukan`);
          searchRef.current?.focus();
        }}
      />
    </>
  );
}