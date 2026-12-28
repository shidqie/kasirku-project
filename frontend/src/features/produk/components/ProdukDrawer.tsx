import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Image as ImageIcon, ScanBarcode, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, type InputVariant } from "@/components/ui/Input";
import { RupiahInput } from "@/components/ui/RupiahInput";
import { Dropdown } from "@/components/ui/Dropdown";
import { Tabs } from "@/components/ui/Tabs";
import { Badge } from "@/components/ui/Badge";
import { BarcodeScanner } from "@/components/shared/BarcodeScanner";
import {
  INITIAL_KATEGORI,
  INITIAL_SATUAN,
  type ProdukItem,
} from "@/features/produk/types/produk-menu.types";
import { formatRupiah } from "@/lib/format";
import { normalisasiBarcode } from "@/lib/barcode";
import { cn } from "@/lib/cn";
import { buatNamaLengkapVarian } from "@/features/produk/utils";
import { readProdukCols } from "@/features/preferensi/storage";

/**
 * Mode drawer:
 *  - create         : produk tunggal ATAU produk induk + varian
 *  - detail / edit  : produk tunggal, varian, atau produk induk
 *  - tambah-varian  : tambah varian baru ke produk induk (drawer terbuka dengan 1 baris kosong)
 *  - kelola-varian  : ubah varian yang ada + tambah varian baru
 */
export type ProdukDrawerMode =
  | "create"
  | "detail"
  | "edit"
  | "tambah-varian"
  | "kelola-varian";

export interface MultiUnitRow {
  id: string;
  satuan: string;
  isi: number;
  hargaJual: number;
  barcode?: string;
  isDasar?: boolean;
  aktif?: boolean;
}

export interface SatuanJualPayload {
  id?: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode?: string;
  isDasar: boolean;
  aktif: boolean;
  urutan: number;
}

/** Varian baru yang dikirim ke backend. SKU dibuat backend (PRD-000002-V01, dst). */
export interface VarianBaruPayload {
  /** Atribut saja ("Strawberry"); nama lengkap dibentuk dari nama induk + atribut. */
  atribut: string;
  barcode?: string;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  stokMin: number;
  satuanJual?: SatuanJualPayload[];
}

/** Perubahan varian yang sudah ada. SKU dan stok tidak diubah dari sini. */
export interface VarianUbahPayload {
  id: string;
  nama?: string;
  atribut?: string;
  barcode?: string;
  hargaBeli?: number;
  hargaJual?: number;
  stokMin: number;
  satuanJual?: SatuanJualPayload[];
}

export interface ProdukSubmitPayload {
  nama: string;
  merek?: string;
  /** Hanya dikirim saat edit; SKU baru selalu dibuat backend. */
  sku?: string;
  barcode?: string;
  kategori: string;
  satuan: string;
  hargaBeli?: number;
  hargaJual?: number;
  stok: number;
  stokMin: number;
  foto?: string;
  /** Terisi hanya saat membuat produk induk. */
  varian?: VarianBaruPayload[];
  /** Daftar satuan jual produk (termasuk satuan dasar). */
  satuanJual?: SatuanJualPayload[];
}

export interface VarianSubmitPayload {
  baru: VarianBaruPayload[];
  ubah: VarianUbahPayload[];
}

type ProdukDrawerProduk = ProdukItem & { merek?: string };

interface ProdukDrawerProps {
  open: boolean;
  mode: ProdukDrawerMode;
  produk: ProdukDrawerProduk | null;
  /** Varian milik produk induk yang sedang dibuka (kosong/undefined = bukan induk). */
  varian?: ProdukItem[];
  saving?: boolean;
  serverError?: string;
  /** Barcode awal ketika membuka form create dari hasil scan. */
  initialBarcode?: string;
  onClose: () => void;
  onSwitchMode: (mode: ProdukDrawerMode) => void;
  onSubmit: (payload: ProdukSubmitPayload) => Promise<void>;
  onSubmitVarian?: (indukId: string, payload: VarianSubmitPayload) => Promise<void>;
  canUpdate?: boolean;
  canUpdateHarga?: boolean;
}

const SATUAN_STORAGE_KEY = "kasirku_satuan_list";
const SATUAN_BERUBAH_EVENT = "kasirku:satuan-berubah";

function readSatuanList() {
  try {
    const raw = localStorage.getItem(SATUAN_STORAGE_KEY);
    if (!raw) return INITIAL_SATUAN;
    const parsed = JSON.parse(raw) as typeof INITIAL_SATUAN;
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_SATUAN;
    const seen = new Set<string>();
    const valid = parsed.filter((x) => {
      const key = String(x?.singkatan ?? "").trim();
      if (!key || seen.has(key.toLowerCase())) return false;
      seen.add(key.toLowerCase());
      return true;
    });
    return valid.length > 0 ? valid : INITIAL_SATUAN;
  } catch {
    return INITIAL_SATUAN;
  }
}

interface FormState {
  nama: string;
  merek: string;
  sku: string;
  barcode: string;
  kategori: string;
  satuan: string;
  hargaBeli: string;
  hargaJual: string;
  stok: string;
  stokMin: string;
  foto: string;
}

interface VarianDraft {
  key: string;
  atribut: string;
  barcode: string;
  hargaBeli: string;
  hargaJual: string;
  stok: string;
  stokMin: string;
  satuanJual: MultiUnitRow[];
}

interface VarianEdit {
  nama: string;
  barcode: string;
  hargaBeli: string;
  hargaJual: string;
  stokMin: string;
  satuanJual: MultiUnitRow[];
}

const EMPTY_FORM: FormState = {
  nama: "",
  merek: "",
  sku: "",
  barcode: "",
  kategori: INITIAL_KATEGORI[0]?.nama ?? "Umum",
  satuan: INITIAL_SATUAN[0]?.singkatan ?? "Pcs",
  hargaBeli: "0",
  hargaJual: "",
  stok: "0",
  stokMin: "5",
  foto: "",
};

const num = (s: string) => Math.max(0, Math.round(Number(s) || 0));

const barisSatuanBaru = (patch: Partial<MultiUnitRow> = {}): MultiUnitRow => ({
  id: `mu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  satuan: "",
  isi: 1,
  hargaJual: 0,
  barcode: "",
  isDasar: false,
  aktif: true,
  ...patch,
});

const barisSatuanDariProduk = (p: {
  id: string;
  satuan: string;
  hargaJual: number;
  barcode?: string | null;
  satuanJual?: {
    id: string;
    nama: string;
    faktorKonversi: number;
    hargaJual: number;
    barcode?: string | null;
    isDasar: boolean;
    aktif: boolean;
    urutan?: number;
  }[];
}): MultiUnitRow[] => {
  const rows = (p.satuanJual ?? []).map((u) => ({
    id: u.id,
    satuan: u.nama,
    isi: u.faktorKonversi,
    hargaJual: u.hargaJual,
    barcode: u.barcode ?? "",
    isDasar: Boolean(u.isDasar),
    aktif: u.aktif !== false,
  }));
  if (rows.length > 0) {
    if (!rows.some((r) => r.isDasar)) rows[0] = { ...rows[0], isDasar: true, isi: 1 };
    return rows;
  }
  return [
    barisSatuanBaru({
      satuan: p.satuan || "Pcs",
      isi: 1,
      hargaJual: p.hargaJual ?? 0,
      barcode: p.barcode ?? "",
      isDasar: true,
      aktif: true,
    }),
  ];
};

const kePayloadSatuan = (rows: MultiUnitRow[]): SatuanJualPayload[] => {
  const baseIdx = Math.max(
    0,
    rows.findIndex((r) => r.isDasar)
  );
  return rows.map((r, i) => ({
    ...(r.id && !r.id.startsWith("mu-") ? { id: r.id } : {}),
    nama: r.satuan.trim(),
    faktorKonversi: i === baseIdx ? 1 : Math.max(1, Math.round(r.isi || 1)),
    hargaJual: Math.max(0, Math.round(r.hargaJual || 0)),
    ...(r.barcode?.trim() ? { barcode: r.barcode.trim() } : {}),
    isDasar: i === baseIdx,
    aktif: r.aktif !== false,
    urutan: i,
  }));
};

const validasiSatuan = (rows: MultiUnitRow[]): string => {
  if (rows.length === 0) return "Minimal satu satuan jual wajib diisi.";
  const nama = new Set<string>();
  for (const r of rows) {
    const n = r.satuan.trim();
    if (!n) return "Nama satuan jual wajib diisi.";
    if (nama.has(n.toLowerCase())) return `Satuan "${n}" terisi lebih dari sekali.`;
    nama.add(n.toLowerCase());
    if (Math.round(r.hargaJual || 0) <= 0) {
      return `Harga jual satuan "${n}" harus lebih dari Rp 0.`;
    }
  }
  return "";
};

const ubahBarisDasar = (
  rows: MultiUnitRow[],
  p: Partial<MultiUnitRow>
): MultiUnitRow[] => {
  const idx = rows.findIndex((r) => r.isDasar);
  const target = idx >= 0 ? idx : 0;
  return rows.map((r, i) => (i === target ? { ...r, ...p } : r));
};

const blankDraft = (hargaBeli = "0", stokMin = "5", satuan = "Pcs"): VarianDraft => ({
  key: `baru-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  atribut: "",
  barcode: "",
  hargaBeli,
  hargaJual: "",
  stok: "0",
  stokMin,
  satuanJual: [
    barisSatuanBaru({ satuan, isi: 1, hargaJual: 0, isDasar: true, aktif: true }),
  ],
});

function marginText(beli: number, jual: number) {
  if (jual <= 0) return { text: "0%", positif: true };
  return { text: `${(((jual - beli) / jual) * 100).toFixed(1)}%`, positif: jual >= beli };
}

// Gaya semua input di drawer ini. Ganti ke "default" untuk kotak penuh.
const INPUT_VARIANT: InputVariant = "underline";

const labelClass = "mb-1.5 block text-xs font-medium text-app-muted";
const sectionTitle = "text-sm font-semibold tracking-tight text-app-text";

/** Draft dianggap "ada isi" bila pengguna sudah mengetik sesuatu; baris kosong tidak memicu konfirmasi tutup. */
const adaIsi = (d: VarianDraft) => Boolean(d.atribut.trim() || d.barcode.trim() || d.hargaJual.trim());

/** Validasi varian baru: atribut unik & terisi, harga jual > 0, barcode tidak kembar. */
function validasiDraft(drafts: VarianDraft[], varianAda: ProdukItem[]): string {
  const atribut = new Set<string>();
  const barcode = new Set<string>(
    varianAda.map((v) => v.barcode.trim()).filter(Boolean)
  );
  for (const d of drafts) {
    const a = d.atribut.trim().toLowerCase();
    if (!a) return "Nama atribut varian wajib diisi.";
    if (atribut.has(a)) return `Varian "${d.atribut.trim()}" terisi dua kali.`;
    atribut.add(a);
    if (num(d.hargaJual) <= 0) return `Harga jual varian "${d.atribut.trim()}" harus lebih dari Rp 0.`;
    const b = d.barcode.trim();
    if (b) {
      if (barcode.has(b)) return `Barcode ${b} sudah dipakai varian lain.`;
      barcode.add(b);
    }
  }
  return "";
}

/** Tampilkan angka dengan pemisah ribuan gaya Indonesia: 12222222 -> 12.222.222 */
function HargaInput({
  value,
  onChange,
  disabled,
  placeholder = "0",
}: {
  value: string | number;
  onChange: (digits: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <RupiahInput
      variant={INPUT_VARIANT}
      value={Number(value) || 0}
      onValueChange={(v) => onChange(v ? String(v) : "")}
      disabled={disabled}
      placeholder={placeholder}
    />
  );
}

/** Tombol scan tanpa border: hanya ikon, dipakai di semua kolom barcode. */
function ScanButton({
  onClick,
  label = "Scan Kamera",
  small = false,
}: {
  onClick: () => void;
  label?: string;
  small?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="shrink-0 border-0 px-2 text-app-muted shadow-none hover:text-app-text"
    >
      <ScanBarcode className={small ? "h-4 w-4" : "h-5 w-5"} />
    </Button>
  );
}

/** Kolom tabel satuan di layar sm ke atas; di HP tiap baris menjadi kartu bertumpuk. */
const KOLOM_SATUAN =
  "sm:grid-cols-[2.75rem_minmax(0,1.4fr)_4.5rem_minmax(0,1fr)_minmax(0,1.2fr)_5.5rem]";

/**
 * Satuan & harga: satuan dasar + satuan lain (renceng, dus, dst).
 * Satuan dipilih dari dropdown. Layar lebar: tabel; HP: kartu per satuan.
 */
function SatuanJualEditor({
  rows,
  onChange,
  hargaBeli,
  tampilMargin,
  compact = false,
  onScan,
}: {
  rows: MultiUnitRow[];
  onChange: (rows: MultiUnitRow[]) => void;
  hargaBeli: number;
  tampilMargin: boolean;
  compact?: boolean;
  onScan?: (rowId: string) => void;
}) {
  const baseIdx = Math.max(
    0,
    rows.findIndex((r) => r.isDasar)
  );
  const base = rows[baseIdx];
  const namaDasar = base?.satuan.trim() || "satuan dasar";

  const patch = (idx: number, p: Partial<MultiUnitRow>) =>
    onChange(rows.map((r, i) => (i === idx ? { ...r, ...p } : r)));

  const pilihDasar = (idx: number) =>
    onChange(rows.map((r, i) => ({ ...r, isDasar: i === idx, isi: i === idx ? 1 : r.isi })));

  const tambah = () =>
    onChange([...rows, barisSatuanBaru({ satuan: "", isi: 1, hargaJual: 0 })]);

  const hapus = (idx: number) => {
    if (rows.length <= 1) return;
    const next = rows.filter((_, i) => i !== idx);
    if (idx === baseIdx) next[0] = { ...next[0], isDasar: true, isi: 1 };
    onChange(next);
  };

  const opsiSatuan = (nilai: string) => {
    const opsi = readSatuanList().map((x) => ({
      value: x.singkatan,
      label: `${x.nama} (${x.singkatan})`,
    }));
    // Satuan lama dari backend yang tidak ada di daftar tetap bisa tampil.
    if (nilai && !opsi.some((o) => o.value === nilai)) opsi.unshift({ value: nilai, label: nilai });
    return opsi;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>Satuan &amp; Harga</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={tambah}
          className="border-0 shadow-none"
        >
          + Tambah satuan
        </Button>
      </div>

      <div className="space-y-3 sm:space-y-0">
        {/* Header kolom: hanya di layar lebar */}
        <div
          className={cn(
            "hidden gap-x-2 px-0 pb-1 text-[11px] font-medium text-app-muted sm:grid",
            KOLOM_SATUAN
          )}
        >
          <span>Dasar</span>
          <span>Satuan</span>
          <span>Isi dasar</span>
          <span>Harga jual</span>
          <span>Barcode</span>
          <span />
        </div>

        {rows.map((r, idx) => {
          const isBase = idx === baseIdx;
          const nonaktif = r.aktif === false;
          const labaUnit = r.hargaJual - hargaBeli * r.isi;
          const marginUnit = r.hargaJual > 0 ? ((labaUnit / r.hargaJual) * 100).toFixed(1) : "0";
          return (
            <div
              key={r.id}
              className={cn(
                "grid grid-cols-2 items-end gap-x-3 gap-y-2 border-b border-app-border/70 py-3 first:pt-1 last:border-b-0",
                "sm:items-start sm:gap-x-2 sm:rounded-none sm:bg-transparent sm:px-0 sm:py-2",
                KOLOM_SATUAN,
                nonaktif && "opacity-60"
              )}
            >
              {/* Dasar */}
              <label className="order-1 flex items-center gap-2 text-xs font-medium text-app-text sm:order-none sm:h-9 sm:text-transparent">
                <input
                  type="radio"
                  name={`satuan-dasar-${rows[0]?.id ?? "x"}`}
                  checked={isBase}
                  onChange={() => pilihDasar(idx)}
                  aria-label={`Jadikan ${r.satuan || "satuan"} satuan dasar`}
                  className="h-4 w-4 accent-app-primary sm:h-3.5 sm:w-3.5"
                />
                <span className="sm:hidden">{isBase ? "Satuan dasar" : "Jadikan satuan dasar"}</span>
              </label>

              {/* Aksi (di HP tampil di baris atas kanan) */}
              <div className="order-2 flex items-center justify-end gap-3 text-[11px] font-medium sm:order-last sm:h-9 sm:flex-col sm:items-end sm:justify-center sm:gap-0.5">
                <button
                  type="button"
                  onClick={() => patch(idx, { aktif: nonaktif })}
                  className="text-app-muted underline-offset-2 hover:underline"
                >
                  {nonaktif ? "Aktifkan" : "Nonaktifkan"}
                </button>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => hapus(idx)}
                    aria-label={`Hapus satuan ${r.satuan || "baru"}`}
                    className="text-danger underline-offset-2 hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>

              {/* Satuan (dropdown) */}
              <div className={cn("order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1", nonaktif && "pointer-events-none")}>
                <span className={cn(labelClass, "sm:hidden")}>Satuan</span>
                <Dropdown
                  variant={INPUT_VARIANT}
                  value={r.satuan}
                  onChange={(v) => patch(idx, { satuan: v })}
                  options={opsiSatuan(r.satuan)}
                  placeholder="Pilih satuan"
                />
              </div>

              {/* Isi dasar */}
              <div className="order-4 min-w-0 sm:order-none">
                <span className={cn(labelClass, "sm:hidden")}>Isi ({namaDasar})</span>
                <Input
                  variant={INPUT_VARIANT}
                  type="number"
                  min={1}
                  value={isBase ? 1 : r.isi}
                  disabled={isBase || nonaktif}
                  onChange={(e) => patch(idx, { isi: Math.max(1, Number(e.target.value) || 1) })}
                />
              </div>

              {/* Harga jual */}
              <div className="order-5 min-w-0 sm:order-none">
                <span className={cn(labelClass, "sm:hidden")}>Harga jual</span>
                <HargaInput
                  value={r.hargaJual}
                  disabled={nonaktif}
                  onChange={(d) => patch(idx, { hargaJual: Number(d) || 0 })}
                />
                {tampilMargin && !compact && (
                  <span
                    className={cn(
                      "mt-0.5 block text-[10px] tabular-nums",
                      labaUnit >= 0 ? "text-success" : "text-danger"
                    )}
                  >
                    Margin {marginUnit}%
                  </span>
                )}
              </div>

              {/* Barcode */}
              <div className="order-6 col-span-2 min-w-0 sm:order-none sm:col-span-1">
                <span className={cn(labelClass, "sm:hidden")}>Barcode</span>
                <div className="flex items-center gap-1">
                  <Input
                    variant={INPUT_VARIANT}
                    value={r.barcode ?? ""}
                    disabled={nonaktif}
                    onChange={(e) => patch(idx, { barcode: e.target.value })}
                    placeholder="opsional"
                  />
                  {onScan && (
                    <ScanButton
                      small
                      label="Scan barcode satuan"
                      onClick={() => onScan(r.id)}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {(() => {
        const previews = rows
          .filter((r) => !r.isDasar && r.satuan.trim() && r.isi > 1)
          .map((r) => `1 ${r.satuan.trim()} = ${r.isi} ${namaDasar}`);
        if (previews.length === 0) return null;
        return (
          <p className="text-[11px] font-medium text-app-text">{previews.join(" · ")}</p>
        );
      })()}
      <p className="text-[11px] text-app-muted">
        Satuan dasar wajib diisi. Stok selalu dalam satuan dasar; isi dasar = jumlah satuan
        dasar per satu satuan jual.
      </p>
    </div>
  );
}

/** Kartu input satu varian baru. */
function VarianBaruCard({
  draft,
  nomor,
  tampilBeli,
  tampilMargin,
  namaInduk,
  onChange,
  onRemove,
  onScan,
}: {
  draft: VarianDraft;
  nomor: number;
  tampilBeli: boolean;
  tampilMargin: boolean;
  namaInduk: string;
  onChange: (patch: Partial<VarianDraft>) => void;
  onRemove?: () => void;
  onScan: () => void;
}) {
  const m = marginText(num(draft.hargaBeli), num(draft.hargaJual));
  const preview = draft.atribut.trim() ? buatNamaLengkapVarian(namaInduk, draft.atribut) : "";
  return (
    <div className="space-y-3 border-b border-app-border/70 pb-4 text-xs last:border-b-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-app-muted">
        Varian {nomor}
      </p>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <label className={labelClass}>Atribut varian *</label>
          <Input
            variant={INPUT_VARIANT}
            value={draft.atribut}
            onChange={(e) => onChange({ atribut: e.target.value })}
            placeholder="Contoh: Strawberry"
          />
          {preview && <p className="mt-1 truncate text-app-muted">Nama: {preview}</p>}
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="mt-6 shrink-0 text-danger hover:underline"
          >
            Hapus
          </button>
        )}
      </div>
      <div>
        <label className={labelClass}>Barcode (opsional)</label>
        <div className="flex items-center gap-1">
          <Input
            variant={INPUT_VARIANT}
            value={draft.barcode}
            onChange={(e) => onChange({ barcode: e.target.value })}
            placeholder="Kosongkan untuk Tanpa Barcode"
          />
          <ScanButton onClick={onScan} />
        </div>
        {!draft.barcode.trim() && (
          <p className="mt-1 text-[11px] text-app-muted">
            Dicatat sebagai Tanpa Barcode
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tampilBeli && (
          <div>
            <label className={labelClass}>Harga beli (Rp)</label>
            <HargaInput value={draft.hargaBeli}
              onChange={(d) => onChange({ hargaBeli: d })}
            />
          </div>
        )}
        <div>
          <label className={labelClass}>Harga jual (Rp) *</label>
          <HargaInput value={draft.hargaJual}
            onChange={(d) => onChange({ hargaJual: d })}
          />
        </div>
        <div>
          <label className={labelClass}>Stok awal</label>
          <Input
            variant={INPUT_VARIANT}
            type="number"
            min={0}
            value={draft.stok}
            onChange={(e) => onChange({ stok: e.target.value })}
          />
        </div>
        <div>
          <label className={labelClass}>Stok minimum</label>
          <Input
            variant={INPUT_VARIANT}
            type="number"
            min={0}
            value={draft.stokMin}
            onChange={(e) => onChange({ stokMin: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-app-muted">Batas peringatan stok menipis.</p>
        </div>
      </div>
      {tampilMargin && (
        <p className="text-app-muted">
          Margin:{" "}
          <span className={cn("font-semibold tabular-nums", m.positif ? "text-success" : "text-danger")}>
            {m.text}
          </span>
        </p>
      )}
      <SatuanJualEditor
        rows={draft.satuanJual}
        onChange={(rows) => {
          const base = rows.find((r) => r.isDasar) ?? rows[0];
          onChange({
            satuanJual: rows,
            ...(base
              ? {
                  hargaJual: String(base.hargaJual),
                  barcode: base.barcode ?? "",
                }
              : {}),
          });
        }}
        hargaBeli={num(draft.hargaBeli)}
        tampilMargin={tampilMargin}
        compact
      />
    </div>
  );
}

export function ProdukDrawer({
  open,
  mode,
  produk,
  varian = [],
  saving = false,
  serverError = "",
  initialBarcode = "",
  onClose,
  onSwitchMode,
  onSubmit,
  onSubmitVarian,
  canUpdate = true,
  canUpdateHarga = true,
}: ProdukDrawerProps) {
  const kategoriOptions = useMemo(() => {
    try {
      const raw = localStorage.getItem("kasirku_kategori_list");
      const list = raw ? (JSON.parse(raw) as typeof INITIAL_KATEGORI) : INITIAL_KATEGORI;
      return list.filter((k) => k.aktif).sort((a, b) => a.urutan - b.urutan);
    } catch {
      return INITIAL_KATEGORI;
    }
  }, [open]);

  const [satuanVer, setSatuanVer] = useState(0);
  useEffect(() => {
    const bump = () => setSatuanVer((v) => v + 1);
    const onStorage = (e: StorageEvent) => {
      if (e.key === SATUAN_STORAGE_KEY || e.key === null) bump();
    };
    window.addEventListener(SATUAN_BERUBAH_EVENT, bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SATUAN_BERUBAH_EVENT, bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const satuanOptions = useMemo(() => {
    void satuanVer;
    return readSatuanList();
  }, [open, satuanVer]);

  // Kolom harga yang disembunyikan di Preferensi Sistem juga disembunyikan dari form.
  const cols = useMemo(() => readProdukCols(), [open]);
  const tampilBeli = cols.hargaBeli;
  const tampilMargin = cols.margin;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [initialSnapshot, setInitialSnapshot] = useState("");
  const [validationError, setValidationError] = useState("");
  /** null = tertutup; "form" = barcode produk; selain itu = key draft varian baru */
  const [scanTarget, setScanTarget] = useState<string | null>(null);
  const [jenisProduk, setJenisProduk] = useState<"TUNGGAL" | "VARIAN">("TUNGGAL");
  const [multiUnits, setMultiUnits] = useState<MultiUnitRow[]>([]);
  const [atributNilai, setAtributNilai] = useState("");
  const [drafts, setDrafts] = useState<VarianDraft[]>([]);
  const [edits, setEdits] = useState<Record<string, VarianEdit>>({});
  /** Tab pada mode kelola-varian: varian yang sudah ada atau varian baru. */
  const [tabVarian, setTabVarian] = useState<"ADA" | "BARU">("ADA");
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Dialog konfirmasi buang perubahan (pengganti window.confirm bawaan browser). */
  const [konfirmTutup, setKonfirmTutup] = useState(false);

  const isInduk = Boolean(produk && varian.length > 0);
  const isVarianMode = mode === "tambah-varian" || mode === "kelola-varian";
  const buatInduk = mode === "create" && jenisProduk === "VARIAN";
  const editInduk = mode === "edit" && isInduk;

  const editsAwal = useMemo(() => {
    const r: Record<string, VarianEdit> = {};
    for (const v of varian) {
      r[v.id] = {
        nama: v.nama,
        barcode: v.barcode ?? "",
        hargaBeli: String(v.hargaBeli),
        hargaJual: String(v.hargaJual),
        stokMin: String(v.stokMin),
        satuanJual: barisSatuanDariProduk({
          id: v.id,
          satuan: v.satuan,
          hargaJual: v.hargaJual,
          barcode: v.barcode,
          satuanJual: v.satuanJual,
        }),
      };
    }
    return r;
  }, [varian]);

  const produkId = produk?.id ?? null;
  const editsAwalRef = useRef(editsAwal);
  editsAwalRef.current = editsAwal;
  const produkRef = useRef(produk);
  produkRef.current = produk;

  useEffect(() => {
    if (!open) return;
    const currentProduk = produkRef.current;
    const currentEditsAwal = editsAwalRef.current;
    setKonfirmTutup(false);
    setValidationError("");
    setJenisProduk("TUNGGAL");
    setMultiUnits([]);
    setAtributNilai("");
    setTabVarian("ADA");

    const baseDrafts =
      mode === "tambah-varian" ? [blankDraft("0", "5", currentProduk?.satuan ?? "Pcs")] : [];
    setDrafts(baseDrafts);
    setEdits(currentEditsAwal);

    let filled: FormState =
      mode === "create" && initialBarcode
        ? { ...EMPTY_FORM, barcode: initialBarcode }
        : EMPTY_FORM;
    let units: MultiUnitRow[] = [
      barisSatuanBaru({
        satuan: INITIAL_SATUAN[0]?.singkatan ?? "Pcs",
        isi: 1,
        hargaJual: 0,
        barcode: mode === "create" && initialBarcode ? initialBarcode : "",
        isDasar: true,
        aktif: true,
      }),
    ];
    if (mode !== "create" && currentProduk) {
      filled = {
        nama: currentProduk.nama,
        merek: currentProduk.merek ?? "",
        sku: currentProduk.sku,
        barcode: currentProduk.barcode ?? "",
        kategori: currentProduk.kategori || "Umum",
        satuan: currentProduk.satuan || "Pcs",
        hargaBeli: String(currentProduk.hargaBeli ?? 0),
        hargaJual: String(currentProduk.hargaJual ?? 0),
        stok: String(currentProduk.stok ?? 0),
        stokMin: String(currentProduk.stokMin ?? 5),
        foto: currentProduk.foto ?? "",
      };
      units = barisSatuanDariProduk(currentProduk);
    }
    setForm(filled);
    setMultiUnits(units);
    setInitialSnapshot(
      JSON.stringify({ filled, units, baseDrafts: baseDrafts.filter(adaIsi), editsAwal: currentEditsAwal })
    );
  }, [open, mode, produkId, initialBarcode]);

  const isDirty = useMemo(
    () =>
      mode !== "detail" &&
      JSON.stringify({ filled: form, baseDrafts: drafts.filter(adaIsi), editsAwal: edits }) !==
        initialSnapshot,
    [mode, form, drafts, edits, initialSnapshot]
  );

  // Pesan error muncul di atas form: gulir ke sana agar tidak terlewat.
  useEffect(() => {
    if (validationError || serverError) {
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [validationError, serverError]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [jenisProduk, tabVarian]);

  const gantiJenis = (j: "TUNGGAL" | "VARIAN") => {
    setJenisProduk(j);
    setValidationError("");
    // Tab varian langsung menyediakan satu kartu kosong agar tidak bingung mulai dari mana.
    if (j === "VARIAN" && drafts.length === 0) {
      setDrafts([blankDraft(form.hargaBeli, form.stokMin, form.satuan || "Pcs")]);
    }
  };

  const handleRequestClose = () => {
    if (isDirty) {
      setKonfirmTutup(true);
      return;
    }
    onClose();
  };

  const hargaBeliNum = num(form.hargaBeli);
  const hargaJualNum = num(form.hargaJual);
  const labaKotor = hargaJualNum - hargaBeliNum;
  const marginPct = hargaJualNum > 0 ? (labaKotor / hargaJualNum) * 100 : 0;
  const rugi = hargaJualNum > 0 && hargaJualNum < hargaBeliNum;

  const ubahFormDasar = (patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setMultiUnits((rows) =>
      ubahBarisDasar(rows, {
        ...(patch.satuan !== undefined ? { satuan: patch.satuan } : {}),
        ...(patch.barcode !== undefined ? { barcode: patch.barcode } : {}),
        ...(patch.hargaJual !== undefined ? { hargaJual: num(patch.hargaJual) } : {}),
      })
    );
  };

  const patchDraft = (key: string, patch: Partial<VarianDraft>) =>
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== key) return d;
        const next = { ...d, ...patch };
        if (
          patch.satuanJual === undefined &&
          (patch.hargaJual !== undefined || patch.barcode !== undefined)
        ) {
          next.satuanJual = ubahBarisDasar(d.satuanJual, {
            ...(patch.hargaJual !== undefined ? { hargaJual: num(patch.hargaJual) } : {}),
            ...(patch.barcode !== undefined ? { barcode: patch.barcode } : {}),
          });
        }
        return next;
      })
    );

  const toBaru = (d: VarianDraft): VarianBaruPayload => {
    const base = d.satuanJual.find((r) => r.isDasar) ?? d.satuanJual[0];
    return {
      atribut: d.atribut.trim(),
      barcode: d.barcode.trim() || undefined,
      hargaBeli: num(d.hargaBeli),
      hargaJual: num(d.hargaJual),
      stok: num(d.stok),
      stokMin: num(d.stokMin),
      satuanJual: kePayloadSatuan(
        ubahBarisDasar(d.satuanJual, {
          satuan: base?.satuan.trim() || "Pcs",
          hargaJual: num(d.hargaJual),
          barcode: d.barcode.trim(),
          isDasar: true,
          isi: 1,
        })
      ),
    };
  };

  /** Isi cepat dari daftar dipisah koma; varian yang sudah ada dipertahankan. */
  const buatDariDaftar = () => {
    const vals = atributNilai
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setDrafts((prev) =>
      vals.map(
        (v) =>
          prev.find((d) => d.atribut.trim().toLowerCase() === v.toLowerCase()) ?? {
            ...blankDraft(form.hargaBeli, form.stokMin, form.satuan || "Pcs"),
            atribut: v,
          }
      )
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");

    // --- Tambah / kelola varian ---
    if (isVarianMode) {
      if (!produk || !onSubmitVarian) return;
      const err = validasiDraft(drafts, varian);
      if (err) {
        setTabVarian("BARU");
        return setValidationError(err);
      }
      for (const d of drafts) {
        const uErr = validasiSatuan(d.satuanJual);
        if (uErr) {
          setTabVarian("BARU");
          return setValidationError(uErr);
        }
      }

      const ubah: VarianUbahPayload[] = [];
      for (const v of varian) {
        const now = edits[v.id];
        const awal = editsAwal[v.id];
        if (!now || JSON.stringify(now) === JSON.stringify(awal)) continue;
        if (!now.nama.trim()) {
          setTabVarian("ADA");
          return setValidationError(`Nama varian tidak boleh kosong.`);
        }
        if (num(now.hargaJual) <= 0) {
          setTabVarian("ADA");
          return setValidationError(`Harga jual "${now.nama}" harus lebih dari Rp 0.`);
        }
        const uErr = validasiSatuan(now.satuanJual);
        if (uErr) {
          setTabVarian("ADA");
          return setValidationError(uErr);
        }
        ubah.push({
          id: v.id,
          nama: now.nama.trim(),
          barcode: now.barcode.trim() || undefined,
          stokMin: num(now.stokMin),
          ...(canUpdateHarga
            ? {
                hargaBeli: num(now.hargaBeli),
                hargaJual: num(now.hargaJual),
                satuanJual: kePayloadSatuan(
                  ubahBarisDasar(now.satuanJual, {
                    hargaJual: num(now.hargaJual),
                    barcode: now.barcode.trim(),
                    isi: 1,
                  })
                ),
              }
            : {}),
        });
      }
      const dipakai = new Set<string>();
      for (const v of varian) {
        const b = (edits[v.id]?.barcode ?? v.barcode ?? "").trim();
        if (!b) continue;
        if (dipakai.has(b)) {
          setTabVarian("ADA");
          return setValidationError(`Barcode ${b} dipakai lebih dari satu varian.`);
        }
        dipakai.add(b);
      }
      if (drafts.length === 0 && ubah.length === 0) {
        return setValidationError("Belum ada perubahan untuk disimpan.");
      }
      await onSubmitVarian(produk.id, { baru: drafts.map(toBaru), ubah });
      return;
    }

    // --- Produk / induk ---
    if (!form.nama.trim()) return setValidationError("Nama produk wajib diisi.");

    if (buatInduk) {
      if (drafts.length === 0) return setValidationError("Tambahkan minimal satu varian.");
      const err = validasiDraft(drafts, []);
      if (err) return setValidationError(err);
    } else if (!editInduk && hargaJualNum <= 0) {
      return setValidationError("Harga jual harus lebih dari Rp 0.");
    }

    if (!buatInduk && !editInduk) {
      const uErr = validasiSatuan(multiUnits);
      if (uErr) return setValidationError(uErr);
    }

    const baseUnit = multiUnits.find((u) => u.isDasar) ?? multiUnits[0];
    const satuanJual = buatInduk || editInduk ? undefined : kePayloadSatuan(multiUnits);

    const bolehKirimHarga = canUpdateHarga || mode !== "edit";
    await onSubmit({
      nama: form.nama.trim(),
      merek: form.merek.trim() || undefined,
      // SKU produk baru dibuat backend. Saat edit, SKU lama dikirim apa adanya.
      sku: mode === "edit" ? form.sku || undefined : undefined,
      barcode:
        buatInduk || editInduk
          ? undefined
          : baseUnit?.barcode?.trim() || form.barcode.trim() || undefined,
      kategori: form.kategori.trim() || "Umum",
      satuan: buatInduk || editInduk ? form.satuan.trim() || "Pcs" : baseUnit?.satuan.trim() || form.satuan.trim() || "Pcs",
      ...(bolehKirimHarga
        ? {
            hargaBeli: buatInduk || editInduk ? 0 : hargaBeliNum,
            hargaJual: buatInduk || editInduk ? 0 : baseUnit?.hargaJual || hargaJualNum,
          }
        : {}),
      stok: buatInduk || editInduk ? 0 : num(form.stok),
      stokMin: num(form.stokMin),
      foto: form.foto || undefined,
      ...(buatInduk ? { varian: drafts.map(toBaru) } : {}),
      ...(bolehKirimHarga && !buatInduk && !editInduk ? { satuanJual } : {}),
    });
  };

  if (!open) return null;

  const title =
    mode === "create"
      ? "Tambah Produk"
      : mode === "edit"
        ? isInduk
          ? "Edit Produk Induk"
          : "Edit Produk"
        : mode === "tambah-varian"
          ? "Tambah Varian"
          : mode === "kelola-varian"
            ? "Kelola Varian"
            : isInduk
              ? "Detail Produk Induk"
              : "Detail Produk";

  const stokStatus =
    (produk?.stok ?? 0) <= 0
      ? { label: "Habis", tone: "danger" as const }
      : (produk?.stok ?? 0) <= (produk?.stokMin ?? 5)
        ? { label: "Menipis", tone: "warning" as const }
        : { label: "Tersedia", tone: "success" as const };

  const fotoBlock = (
    <div>
      <label className={labelClass}>Foto Produk (opsional)</label>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-app-border bg-app-surface text-app-muted">
          {form.foto ? (
            <img src={form.foto} alt="Preview produk" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-5 w-5" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer rounded-md border border-app-border px-3 py-1.5 text-xs font-medium text-app-text transition hover:bg-app-subtle">
            {form.foto ? "Ganti Foto" : "Pilih Foto"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === "string") {
                    setForm((f) => ({ ...f, foto: reader.result as string }));
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {form.foto && (
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, foto: "" }))}
              className="rounded-lg px-2.5 py-1.5 text-xs text-danger hover:bg-app-subtle"
            >
              Hapus Foto
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const panelAda = varian.length > 0 && (
    <section className="space-y-2">
      <h3 className={sectionTitle}>Varian saat ini ({varian.length})</h3>
      {varian.map((v) => {
        const ed = edits[v.id];
        if (!ed) return null;
        const m = marginText(num(ed.hargaBeli), num(ed.hargaJual));
        const set = (patch: Partial<VarianEdit>) =>
          setEdits((prev) => ({ ...prev, [v.id]: { ...prev[v.id], ...patch } }));
        return (
          <div
            key={v.id}
            className="space-y-3 border-b border-app-border/70 pb-4 text-xs last:border-b-0"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <label className={labelClass}>Nama varian</label>
                <Input
                  variant={INPUT_VARIANT}
                  value={ed.nama}
                  onChange={(e) => set({ nama: e.target.value })}
                  placeholder="Nama varian"
                />
                <p className="truncate text-app-muted">
                  {v.sku} · Stok {v.stok} {v.satuan}
                </p>
              </div>
              {!v.aktif && <Badge tone="neutral">Nonaktif</Badge>}
            </div>
            <div>
              <label className={labelClass}>Barcode (opsional)</label>
              <div className="flex items-center gap-1">
                <Input
                  variant={INPUT_VARIANT}
                  value={ed.barcode}
                  onChange={(e) =>
                    set({
                      barcode: e.target.value,
                      satuanJual: ubahBarisDasar(ed.satuanJual, {
                        barcode: e.target.value,
                      }),
                    })
                  }
                  placeholder="Kosongkan untuk Tanpa Barcode"
                />
                <ScanButton onClick={() => setScanTarget(`edit:${v.id}`)} />
              </div>
              {!ed.barcode.trim() && (
                <p className="mt-1 text-[11px] text-app-muted">
                  Dicatat sebagai Tanpa Barcode
                </p>
              )}
            </div>
            <div className={cn("grid gap-2", tampilBeli ? "grid-cols-3" : "grid-cols-2")}>
              {tampilBeli && (
                <div>
                  <label className={labelClass}>Harga beli</label>
                  <HargaInput value={ed.hargaBeli}
                    disabled={!canUpdateHarga}
                    onChange={(d) => set({ hargaBeli: d })}
                  />
                </div>
              )}
              <div>
                <label className={labelClass}>Harga jual</label>
                <HargaInput value={ed.hargaJual}
                  disabled={!canUpdateHarga}
                  onChange={(d) =>
                    set({
                      hargaJual: d,
                      satuanJual: ubahBarisDasar(ed.satuanJual, {
                        hargaJual: num(d),
                      }),
                    })
                  }
                />
              </div>
              <div>
                <label className={labelClass}>Stok min.</label>
                <Input
                  variant={INPUT_VARIANT}
                  type="number"
                  min={0}
                  value={ed.stokMin}
                  onChange={(e) => set({ stokMin: e.target.value })}
                />
                <p className="mt-1 text-[11px] text-app-muted">Batas peringatan stok menipis.</p>
              </div>
            </div>
            {tampilMargin && (
              <p className="text-app-muted">
                Margin:{" "}
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    m.positif ? "text-success" : "text-danger"
                  )}
                >
                  {m.text}
                </span>
              </p>
            )}
            <SatuanJualEditor
              rows={ed.satuanJual}
              onChange={(rows) => {
                const base = rows.find((r) => r.isDasar) ?? rows[0];
                set({
                  satuanJual: rows,
                  ...(base
                    ? {
                        hargaJual: String(base.hargaJual),
                        barcode: base.barcode ?? "",
                      }
                    : {}),
                });
              }}
              hargaBeli={num(ed.hargaBeli)}
              tampilMargin={tampilMargin}
              compact
            />
          </div>
        );
      })}
    </section>
  );

  const panelBaru = (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className={sectionTitle}>Varian baru</h3>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="border-0 shadow-none"
          onClick={() => setDrafts((prev) => [...prev, blankDraft()])}
        >
          + Tambah Varian
        </Button>
      </div>
      {drafts.length === 0 && (
        <p className="text-xs text-app-muted">
          Belum ada varian baru. Pilih &quot;+ Tambah Varian&quot; untuk menambahkan.
        </p>
      )}
      {drafts.map((d, i) => (
        <VarianBaruCard
          key={d.key}
          nomor={i + 1}
          tampilBeli={tampilBeli}
          tampilMargin={tampilMargin}
          draft={d}
          namaInduk={produk?.nama ?? ""}
          onChange={(patch) => patchDraft(d.key, patch)}
          onRemove={() => setDrafts((prev) => prev.filter((x) => x.key !== d.key))}
          onScan={() => setScanTarget(d.key)}
        />
      ))}
    </section>
  );

  const panelProduk = (
    <>
      {mode === "create" && (
        <p className="border-l-2 border-app-border pl-3 py-1 text-xs leading-relaxed text-app-muted">
          {jenisProduk === "TUNGGAL"
            ? "Satu produk dengan satu harga dan stok. Cocok untuk barang tanpa pilihan rasa, ukuran, atau warna."
            : "Satu produk induk dengan beberapa pilihan (rasa, ukuran, warna). Setiap varian punya harga, stok, dan SKU sendiri."}
        </p>
      )}
      <section className="space-y-3">
        <h3 className={sectionTitle}>Informasi Produk</h3>
        {fotoBlock}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>
              {buatInduk || editInduk ? "Nama Produk Induk *" : "Nama Produk *"}
            </label>
            <Input
              variant={INPUT_VARIANT}
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
              placeholder={
                buatInduk ? "Contoh: Cimory Yogurt" : "Contoh: Indomie Goreng Rendang"
              }
            />
          </div>
          <div>
            <label className={labelClass}>Merek (opsional)</label>
            <Input
              variant={INPUT_VARIANT}
              value={form.merek}
              onChange={(e) => setForm((f) => ({ ...f, merek: e.target.value }))}
              placeholder="Contoh: Indomie"
            />
          </div>
        </div>

        {!buatInduk && !editInduk && (
          <div>
            <label className={labelClass}>Barcode (opsional)</label>
            <div className="flex items-center gap-1">
              <Input
                variant={INPUT_VARIANT}
                value={form.barcode}
                onChange={(e) => ubahFormDasar({ barcode: e.target.value })}
                placeholder="Kosongkan untuk Tanpa Barcode"
              />
              <ScanButton onClick={() => setScanTarget("form")} />
            </div>
            {!form.barcode.trim() && (
              <p className="mt-1 text-[11px] text-app-muted">
                Dicatat sebagai Tanpa Barcode
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="produk-kategori" className={labelClass}>Kategori *</label>
            <Dropdown
              id="produk-kategori"
              variant={INPUT_VARIANT}
              value={form.kategori}
              onChange={(v) => setForm((f) => ({ ...f, kategori: v }))}
              options={kategoriOptions.map((k) => ({ value: k.nama, label: k.nama }))}
              placeholder="Pilih kategori"
              searchable={kategoriOptions.length > 8}
              searchPlaceholder="Cari kategori..."
            />
          </div>
          {!editInduk && (
            <div>
              <label htmlFor="produk-satuan" className={labelClass}>Satuan Dasar *</label>
              <Dropdown
                id="produk-satuan"
                variant={INPUT_VARIANT}
                value={form.satuan}
                onChange={(v) => ubahFormDasar({ satuan: v })}
                options={satuanOptions.map((x) => ({
                  value: x.singkatan,
                  label: `${x.nama} (${x.singkatan})`,
                }))}
                searchable={satuanOptions.length > 8}
                searchPlaceholder="Cari satuan..."
              />
            </div>
          )}
        </div>
      </section>

      {buatInduk && (
        <section className="space-y-3 border-t border-app-border pt-5">
          <div className="flex items-center justify-between">
            <h3 className={sectionTitle}>Varian Produk</h3>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="border-0 shadow-none"
              onClick={() =>
                setDrafts((prev) => [
                  ...prev,
                  blankDraft(form.hargaBeli, form.stokMin, form.satuan || "Pcs"),
                ])
              }
            >
              + Tambah Varian
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            <Input
              variant={INPUT_VARIANT}
              value={atributNilai}
              onChange={(e) => setAtributNilai(e.target.value)}
              placeholder="Isi cepat, pisah koma (mis. Strawberry, Blueberry)"
            />
            <Button
              type="button"
              variant="ghost"
              className="shrink-0 border-0 shadow-none"
              onClick={buatDariDaftar}
            >
              Buat
            </Button>
          </div>
          <p className="text-xs text-app-muted">
            Nama lengkap dibentuk otomatis dari nama induk dan atribut. SKU dibuat
            otomatis saat disimpan.
          </p>
          {drafts.map((d, i) => (
            <VarianBaruCard
              key={d.key}
              nomor={i + 1}
              tampilBeli={tampilBeli}
              tampilMargin={tampilMargin}
              draft={d}
              namaInduk={form.nama}
              onChange={(patch) => patchDraft(d.key, patch)}
              onRemove={() =>
                setDrafts((prev) => prev.filter((x) => x.key !== d.key))
              }
              onScan={() => setScanTarget(d.key)}
            />
          ))}
        </section>
      )}

      {!buatInduk && !editInduk && (
        <>
          <section className="space-y-3 border-t border-app-border pt-5">
            <h3 className={sectionTitle}>Harga Produk</h3>
            <div className="grid grid-cols-2 gap-3">
              {tampilBeli && (
                <div>
                  <label className={labelClass}>Harga Beli (Rp)</label>
                  <HargaInput value={form.hargaBeli}
                    disabled={!canUpdateHarga}
                    onChange={(d) => setForm((f) => ({ ...f, hargaBeli: d }))}
                  />
                </div>
              )}
              <div>
                <label className={labelClass}>Harga Jual (Rp) *</label>
                <HargaInput value={form.hargaJual}
                  disabled={!canUpdateHarga}
                  onChange={(d) => ubahFormDasar({ hargaJual: d })}
                />
              </div>
              {tampilMargin && (
                <>
                  <div className="border-t border-app-border/70 pt-2">
                    <span className="block text-[11px] text-app-muted">Laba Kotor / Unit</span>
                    <span className="text-sm font-semibold tabular-nums text-app-text">
                      {formatRupiah(labaKotor)}
                    </span>
                  </div>
                  <div className="border-t border-app-border/70 pt-2">
                    <span className="block text-[11px] text-app-muted">Margin</span>
                    <span
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        labaKotor >= 0 ? "text-success" : "text-danger"
                      )}
                    >
                      {marginPct.toFixed(1)}%
                    </span>
                  </div>
                </>
              )}
            </div>
            {rugi && tampilBeli && (
              <p className="flex items-center gap-1.5 text-xs text-danger">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Harga jual lebih rendah daripada harga beli.</span>
              </p>
            )}
            <div className="pt-1">
            <SatuanJualEditor
              rows={multiUnits}
              onChange={(rows) => {
                const base = rows.find((r) => r.isDasar) ?? rows[0];
                setMultiUnits(rows);
                if (base) {
                  setForm((f) => ({
                    ...f,
                    satuan: base.satuan,
                    hargaJual: String(base.hargaJual),
                    barcode: base.barcode ?? "",
                  }));
                }
              }}
              hargaBeli={hargaBeliNum}
              tampilMargin={tampilMargin}
              onScan={(rowId) => setScanTarget(`unit:main:${rowId}`)}
            />
            </div>
          </section>

          <section className="space-y-3 border-t border-app-border pt-5">
            <h3 className={sectionTitle}>Persediaan</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>
                  {mode === "edit" ? "Stok Saat Ini (Read-only)" : "Stok Awal"}
                </label>
                <Input
                  variant={INPUT_VARIANT}
                  type="number"
                  min={0}
                  value={form.stok}
                  disabled={mode === "edit"}
                  onChange={(e) => setForm((f) => ({ ...f, stok: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Stok Minimum</label>
                <Input
                  variant={INPUT_VARIANT}
                  type="number"
                  min={0}
                  value={form.stokMin}
                  onChange={(e) => setForm((f) => ({ ...f, stokMin: e.target.value }))}
                />
              </div>
            </div>
          </section>

        </>
      )}
    </>
  );

  // Dirender lewat portal ke <body> agar berada di atas menu bawah aplikasi (Beranda, Quick Action, dst).
  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/35 transition-opacity">
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col border-l border-app-border bg-app-surface shadow-2xl sm:w-[580px]"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {/* Header Sticky */}
        <div className="flex shrink-0 items-center justify-between border-b border-app-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-app-text">{title}</h2>
            {isVarianMode && produk && (
              <p className="truncate text-xs text-app-muted">{produk.nama}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Tutup drawer"
            className="rounded-lg p-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Konten Scrollable */}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          {mode === "detail" && produk ? (
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-app-border bg-app-surface text-app-muted">
                  {produk.foto ? (
                    <img
                      src={produk.foto}
                      alt={produk.nama}
                      className="h-16 w-16 rounded-xl object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-lg font-semibold text-app-text">{produk.nama}</h3>
                    <Badge tone={produk.aktif ? "success" : "neutral"}>
                      {produk.aktif ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                  <p className="text-sm text-app-muted">{produk.sku}</p>
                </div>
              </div>

              <section className="space-y-2">
                <h4 className={sectionTitle}>Informasi Produk</h4>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-app-border py-3 text-sm">
                  <div>
                    <dt className="text-xs text-app-muted">Kode Produk</dt>
                    <dd className="font-mono-label font-medium text-app-text">{produk.sku}</dd>
                  </div>
                  {!isInduk && (
                    <div>
                      <dt className="text-xs text-app-muted">Barcode</dt>
                      <dd className="font-mono-label font-medium text-app-text">
                        {produk.barcode || "Tanpa Barcode"}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-app-muted">Kategori</dt>
                    <dd className="font-medium text-app-text">{produk.kategori}</dd>
                  </div>
                  {produk.merek && (
                    <div>
                      <dt className="text-xs text-app-muted">Merek</dt>
                      <dd className="font-medium text-app-text">{produk.merek}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-app-muted">Satuan Dasar</dt>
                    <dd className="font-medium text-app-text">{produk.satuan || "-"}</dd>
                  </div>
                </dl>
              </section>

              {isInduk ? (
                <section className="space-y-2">
                  <h4 className={sectionTitle}>Varian ({varian.length})</h4>
                  <div className="divide-y divide-app-border text-sm">
                    {varian.map((v) => {
                      const m = marginText(v.hargaBeli, v.hargaJual);
                      return (
                        <div key={v.id} className="space-y-0.5 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="min-w-0 truncate font-medium text-app-text">{v.nama}</p>
                            {!v.aktif && <Badge tone="neutral">Nonaktif</Badge>}
                          </div>
                          <p className="truncate text-xs text-app-muted">
                            {v.sku}
                            {v.barcode && ` · ${v.barcode}`}
                          </p>
                          <p className="text-xs tabular-nums text-app-muted">
                            Stok {v.stok} {v.satuan}
                            {tampilBeli && ` · Beli ${formatRupiah(v.hargaBeli)}`}
                            {` · Jual ${formatRupiah(v.hargaJual)}`}
                            {tampilMargin && (
                              <>
                                {" · "}
                                <span className={m.positif ? "text-success" : "text-danger"}>
                                  {m.text}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <>
                  <section className="space-y-2">
                    <h4 className={sectionTitle}>Informasi Harga</h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-app-border py-3 text-sm">
                      {tampilBeli && (
                        <div>
                          <dt className="text-xs text-app-muted">Harga Beli</dt>
                          <dd className="font-medium tabular-nums text-app-text">
                            {formatRupiah(produk.hargaBeli)}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-xs text-app-muted">Harga Jual</dt>
                        <dd className="font-semibold tabular-nums text-app-text">
                          {formatRupiah(produk.hargaJual)}
                        </dd>
                      </div>
                      {tampilMargin && (
                        <>
                          <div>
                            <dt className="text-xs text-app-muted">Laba Kotor / Unit</dt>
                            <dd className="font-medium tabular-nums text-app-text">
                              {formatRupiah(produk.hargaJual - produk.hargaBeli)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-app-muted">Margin</dt>
                            <dd
                              className={cn(
                                "font-semibold tabular-nums",
                                produk.hargaJual - produk.hargaBeli >= 0
                                  ? "text-success"
                                  : "text-danger"
                              )}
                            >
                              {marginText(produk.hargaBeli, produk.hargaJual).text}
                            </dd>
                          </div>
                        </>
                      )}
                    </dl>
                    {(() => {
                      const units = (produk.satuanJual ?? []).filter(
                        (u) => u.aktif !== false && !u.isDasar
                      );
                      if (units.length === 0) return null;
                      return (
                        <div className="space-y-2 pt-2">
                          <p className="text-xs font-medium text-app-muted">
                            Harga Satuan Lainnya ({units.length})
                          </p>
                          <div className="divide-y divide-app-border rounded-lg border border-app-border text-sm">
                            {units.map((u) => (
                              <div
                                key={u.id ?? `${u.nama}-${u.faktorKonversi}`}
                                className="flex items-center justify-between gap-3 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-app-text">
                                    {u.nama}
                                    {u.faktorKonversi > 1 && (
                                      <span className="ml-1.5 text-xs font-normal text-app-muted">
                                        (Isi {u.faktorKonversi} {produk.satuan})
                                      </span>
                                    )}
                                  </p>
                                  <p className="truncate font-mono-label text-xs text-app-muted">
                                    {u.barcode || "Tanpa Barcode"}
                                  </p>
                                </div>
                                <span className="shrink-0 font-semibold tabular-nums text-app-text">
                                  {formatRupiah(u.hargaJual)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </section>

                  <section className="space-y-2">
                    <h4 className={sectionTitle}>Informasi Persediaan</h4>
                    <dl className="grid grid-cols-3 gap-3 border-y border-app-border py-3 text-sm">
                      <div>
                        <dt className="text-xs text-app-muted">Stok Saat Ini</dt>
                        <dd className="font-semibold tabular-nums text-app-text">
                          {produk.stok} {produk.satuan}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-app-muted">Stok Minimum</dt>
                        <dd className="font-medium tabular-nums text-app-text">
                          {produk.stokMin} {produk.satuan}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-app-muted">Status Stok</dt>
                        <dd className="mt-0.5">
                          <Badge tone={stokStatus.tone}>{stokStatus.label}</Badge>
                        </dd>
                      </div>
                    </dl>
                  </section>
                </>
              )}
            </div>
          ) : (
            <form id="produk-drawer-form" onSubmit={handleFormSubmit} className="space-y-6">
              {(validationError || serverError) && (
                <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
                  {validationError || serverError}
                </p>
              )}

              {isVarianMode ? (
                produk ? (
                  mode === "kelola-varian" ? (
                    <Tabs
                      value={tabVarian}
                      onValueChange={(v) => setTabVarian(v as "ADA" | "BARU")}
                      panelClassName="space-y-6"
                      items={[
                        {
                          id: "ADA",
                          label: `Varian Saat Ini (${varian.length})`,
                          content: panelAda,
                        },
                        {
                          id: "BARU",
                          label: drafts.length > 0 ? `Tambah Varian (${drafts.length})` : "Tambah Varian",
                          content: panelBaru,
                        },
                      ]}
                    />
                  ) : (
                    panelBaru
                  )
                ) : null
              ) : mode === "create" ? (
                <Tabs
                  value={jenisProduk}
                  onValueChange={(v) => gantiJenis(v as "TUNGGAL" | "VARIAN")}
                  panelClassName="space-y-6"
                  items={[
                    { id: "TUNGGAL", label: "Produk Tunggal", content: panelProduk },
                    {
                      id: "VARIAN",
                      label: drafts.length > 0 ? `Dengan Varian (${drafts.length})` : "Dengan Varian",
                      content: panelProduk,
                    },
                  ]}
                />
              ) : (
                panelProduk
              )}
            </form>
          )}
        </div>

        {/* Footer Sticky */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-app-border bg-app-surface px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {mode === "detail" ? (
            <>
              <Button type="button" variant="ghost" onClick={handleRequestClose}>
                Tutup
              </Button>
              {canUpdate && isInduk && (
                <Button type="button" variant="outline" onClick={() => onSwitchMode("kelola-varian")}>
                  Kelola Varian
                </Button>
              )}
              {canUpdate && (
                <Button type="button" onClick={() => onSwitchMode("edit")}>
                  {isInduk ? "Edit Produk Induk" : "Edit Produk"}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={handleRequestClose}>
                Batal
              </Button>
              <Button type="submit" form="produk-drawer-form" loading={saving}>
                {mode === "create"
                  ? buatInduk && drafts.length > 0
                    ? `Simpan Produk & ${drafts.length} Varian`
                    : "Simpan Produk"
                  : isVarianMode
                    ? "Simpan Varian"
                    : "Simpan Perubahan"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Konfirmasi tutup: pengganti alert bawaan browser */}
      {konfirmTutup && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setKonfirmTutup(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="konfirm-tutup-judul"
            aria-describedby="konfirm-tutup-isi"
            className="w-full max-w-sm rounded-2xl bg-app-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="konfirm-tutup-judul" className="text-base font-semibold text-app-text">
              Buang perubahan?
            </h3>
            <p id="konfirm-tutup-isi" className="mt-1.5 text-sm leading-relaxed text-app-muted">
              Perubahan belum disimpan. Jika ditutup sekarang, data yang sudah Anda isi akan hilang.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={() => setKonfirmTutup(false)}>
                Lanjut mengisi
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setKonfirmTutup(false);
                  onClose();
                }}
              >
                Buang &amp; tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Scanner */}
      {scanTarget !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-app-border bg-app-surface p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-app-text">Scan Barcode</h3>
              <button
                type="button"
                onClick={() => setScanTarget(null)}
                className="rounded p-1 text-app-muted hover:bg-app-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <BarcodeScanner
              onScan={(raw) => {
                const code = normalisasiBarcode(raw);
                if (scanTarget === "form") {
                  ubahFormDasar({ barcode: code });
                } else if (scanTarget.startsWith("edit:")) {
                  const id = scanTarget.slice(5);
                  setEdits((prev) => ({
                    ...prev,
                    [id]: {
                      ...prev[id],
                      barcode: code,
                      satuanJual: ubahBarisDasar(prev[id].satuanJual, { barcode: code }),
                    },
                  }));
                } else if (scanTarget.startsWith("unit:")) {
                  const rest = scanTarget.slice(5);
                  const sep = rest.indexOf(":");
                  const kind = rest.slice(0, sep);
                  const unitId = rest.slice(sep + 1);
                  const setRowBarcode = (rows: MultiUnitRow[]) =>
                    rows.map((r) => (r.id === unitId ? { ...r, barcode: code } : r));
                  if (kind === "main") {
                    setMultiUnits((rows) => setRowBarcode(rows));
                  } else if (kind === "draft") {
                    setDrafts((prev) =>
                      prev.map((d) => ({
                        ...d,
                        satuanJual: setRowBarcode(d.satuanJual),
                      }))
                    );
                  } else if (kind === "edit") {
                    setEdits((prev) => ({
                      ...prev,
                      [unitId.slice(0, unitId.lastIndexOf("~"))]: {
                        ...prev[unitId.slice(0, unitId.lastIndexOf("~"))],
                        satuanJual: setRowBarcode(
                          prev[unitId.slice(0, unitId.lastIndexOf("~"))].satuanJual
                        ),
                      },
                    }));
                  }
                } else {
                  patchDraft(scanTarget, { barcode: code });
                }
                setScanTarget(null);
              }}
            />
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}