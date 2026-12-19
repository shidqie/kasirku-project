import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type {
  LaporanOpsi,
  LaporanQueryParams,
} from "@/features/laporan/api";
import { tanggalHariIni } from "@/features/laporan/labels";

interface LaporanFilterBarProps {
  value: LaporanQueryParams;
  defaultValue: LaporanQueryParams;
  opsi: LaporanOpsi | null;
  onChange: (next: LaporanQueryParams) => void;
  showStatusPiutang?: boolean;
  showSortProduk?: boolean;
  showStatusTransaksi?: boolean;
}

const PRESET_OPTIONS = [
  { value: "hari_ini", label: "Hari ini" },
  { value: "kemarin", label: "Kemarin" },
  { value: "7_hari", label: "7 hari terakhir" },
  { value: "bulan_ini", label: "Bulan ini" },
  { value: "tahun_ini", label: "Tahun ini" },
  { value: "manual", label: "Rentang manual" },
  { value: "semua", label: "Semua periode" },
];

const METODE_OPTIONS = [
  { value: "ALL", label: "Semua metode" },
  { value: "TUNAI", label: "Tunai" },
  { value: "QRIS", label: "QRIS" },
  { value: "KASBON", label: "Kasbon" },
  { value: "TRANSFER", label: "Transfer" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Semua status" },
  { value: "BERHASIL", label: "Berhasil" },
  { value: "PENDING", label: "Menunggu" },
  { value: "DIBATALKAN", label: "Dibatalkan" },
  { value: "REFUND", label: "Retur" },
];

const STATUS_PIUTANG_OPTIONS = [
  { value: "ALL", label: "Semua status piutang" },
  { value: "BELUM_LUNAS", label: "Belum lunas" },
  { value: "SEBAGIAN", label: "Dibayar sebagian" },
  { value: "LUNAS", label: "Lunas" },
];

const SORT_PRODUK_OPTIONS = [
  { value: "qty", label: "Urut jumlah terjual" },
  { value: "omzet", label: "Urut total penjualan" },
];

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="mb-1 block text-xs font-medium text-app-muted"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function LaporanFilterBar({
  value,
  defaultValue,
  opsi,
  onChange,
  showStatusPiutang = false,
  showSortProduk = true,
  showStatusTransaksi = true,
}: LaporanFilterBarProps) {
  const preset = value.preset ?? "bulan_ini";
  const kasirOptions = [
    { value: "", label: "Semua kasir" },
    ...(opsi?.kasir ?? []).map((kasir) => ({
      value: kasir.id,
      label: kasir.nama,
    })),
  ];
  const produkOptions = [
    { value: "", label: "Semua produk" },
    ...(opsi?.produk ?? []).map((produk) => ({
      value: produk.id,
      label: produk.nama,
    })),
  ];
  const kategoriOptions = [
    { value: "", label: "Semua kategori" },
    ...(opsi?.kategori ?? []).map((kategori) => ({
      value: kategori,
      label: kategori,
    })),
  ];

  const setPreset = (nextPreset: string) => {
    const next: LaporanQueryParams = {
      ...value,
      preset: nextPreset as LaporanQueryParams["preset"],
    };
    if (nextPreset === "manual") {
      const hariIni = tanggalHariIni();
      next.dari = next.dari || hariIni;
      next.sampai = next.sampai || hariIni;
    } else {
      delete next.dari;
      delete next.sampai;
    }
    onChange(next);
  };

  const set = (key: keyof LaporanQueryParams, val: string) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <div className="space-y-3 border-y border-app-border py-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Periode" htmlFor="laporan-periode">
          <Select
            id="laporan-periode"
            value={preset}
            options={PRESET_OPTIONS}
            onChange={(event) => setPreset(event.target.value)}
          />
        </Field>

        {preset === "manual" && (
          <>
            <Field label="Dari tanggal" htmlFor="laporan-dari">
              <Input
                id="laporan-dari"
                type="date"
                value={value.dari ?? ""}
                onChange={(event) => set("dari", event.target.value)}
              />
            </Field>
            <Field label="Sampai tanggal" htmlFor="laporan-sampai">
              <Input
                id="laporan-sampai"
                type="date"
                value={value.sampai ?? ""}
                onChange={(event) => set("sampai", event.target.value)}
              />
            </Field>
          </>
        )}

        <Field label="Kasir" htmlFor="laporan-kasir">
          <Select
            id="laporan-kasir"
            value={value.kasirId ?? ""}
            options={kasirOptions}
            onChange={(event) => set("kasirId", event.target.value)}
          />
        </Field>

        <Field label="Produk" htmlFor="laporan-produk">
          <Select
            id="laporan-produk"
            value={value.produkId ?? ""}
            options={produkOptions}
            onChange={(event) => set("produkId", event.target.value)}
          />
        </Field>

        <Field label="Kategori" htmlFor="laporan-kategori">
          <Select
            id="laporan-kategori"
            value={value.kategori ?? ""}
            options={kategoriOptions}
            onChange={(event) => set("kategori", event.target.value)}
          />
        </Field>

        <Field label="Metode bayar" htmlFor="laporan-metode">
          <Select
            id="laporan-metode"
            value={value.metode ?? "ALL"}
            options={METODE_OPTIONS}
            onChange={(event) => set("metode", event.target.value)}
          />
        </Field>

        {showStatusTransaksi && (
          <Field label="Status transaksi" htmlFor="laporan-status">
            <Select
              id="laporan-status"
              value={value.status ?? "ALL"}
              options={STATUS_OPTIONS}
              onChange={(event) => set("status", event.target.value)}
            />
          </Field>
        )}

        {showStatusPiutang && (
          <Field label="Status piutang" htmlFor="laporan-status-piutang">
            <Select
              id="laporan-status-piutang"
              value={value.statusPiutang ?? "ALL"}
              options={STATUS_PIUTANG_OPTIONS}
              onChange={(event) => set("statusPiutang", event.target.value)}
            />
          </Field>
        )}

        {showSortProduk && (
          <Field label="Urutan produk" htmlFor="laporan-sort-produk">
            <Select
              id="laporan-sort-produk"
              value={value.sortProduk ?? "qty"}
              options={SORT_PRODUK_OPTIONS}
              onChange={(event) => set("sortProduk", event.target.value)}
            />
          </Field>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={() => onChange({ ...defaultValue })}
        >
          Atur ulang filter
        </Button>
      </div>
    </div>
  );
}
