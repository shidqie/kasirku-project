import type { ReactNode } from "react";
import type { DataTableColumn } from "@/components/table/DataTable";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/cn";

/**
 * Baris minimum untuk kolom produk seragam (Stok Barang, Supplier, pemilih
 * produk, dan form barang masuk/keluar). Bentuknya kompatibel dengan Produk,
 * StokRow, dan DokumenStokItem.produk.
 */
export interface BarisProdukKolom {
  id: string;
  nama: string;
  sku: string;
  barcode?: string | null;
  satuan: string;
  stok: number;
  stokMin?: number;
  hargaJual: number;
  kategori?: string;
}

export interface OpsiKolomProduk {
  /** Render kolom aksi. Tanpa ini kolom Aksi tidak ditampilkan. */
  aksi?: (row: BarisProdukKolom) => ReactNode;
  headerAksi?: string;
  classNameAksi?: string;
}

const Dash = () => <span className="text-app-muted/50">—</span>;

/** Definisi kolom seragam: Produk | SKU / Barcode | Satuan | Stok | Harga jual | Aksi. */
export function buatKolomProduk<T extends BarisProdukKolom>(
  opsi: OpsiKolomProduk = {}
): DataTableColumn<T>[] {
  const kolom: DataTableColumn<T>[] = [
    {
      id: "produk",
      header: "Produk",
      className: "min-w-[140px] text-sm",
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-app-text">{p.nama}</p>
          {p.kategori && <p className="truncate text-xs text-app-muted">{p.kategori}</p>}
        </div>
      ),
      mobileCell: (p) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-app-text">{p.nama}</span>
          <span className="block truncate text-xs text-app-muted">
            {[p.kategori, p.satuan, `Stok ${p.stok}`].filter(Boolean).join(" · ")}
          </span>
        </span>
      ),
    },
    {
      id: "sku_barcode",
      header: "SKU / Barcode",
      width: "11rem",
      hideBelow: "lg",
      className: "text-xs",
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-app-text">{p.sku || <Dash />}</p>
          <p className="truncate font-mono-label text-app-muted">{p.barcode || <Dash />}</p>
        </div>
      ),
      mobileCell: () => null,
    },
    {
      id: "satuan",
      header: "Satuan",
      width: "5rem",
      hideBelow: "md",
      nowrap: true,
      className: "text-sm capitalize text-app-muted",
      cell: (p) => p.satuan || <Dash />,
      mobileCell: () => null,
    },
    {
      id: "stok",
      header: "Stok",
      width: "5rem",
      hideBelow: "sm",
      align: "right",
      nowrap: true,
      className: "text-sm tabular-nums",
      cell: (p) => (
        <span
          className={cn(
            p.stok <= 0
              ? "font-medium text-danger"
              : p.stokMin !== undefined && p.stok <= p.stokMin
                ? "font-medium text-warning"
                : "text-app-text"
          )}
        >
          {p.stok <= 0 ? "Habis" : p.stok}
        </span>
      ),
      mobileCell: () => null,
    },
    {
      id: "hargaJual",
      header: "Harga jual",
      align: "right",
      nowrap: true,
      className: "whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm",
      cell: (p) => formatRupiah(p.hargaJual ?? 0),
      mobileCell: (p) => (
        <span className="whitespace-nowrap">{formatRupiah(p.hargaJual ?? 0)}</span>
      ),
    },
  ];

  if (opsi.aksi) {
    const aksi = opsi.aksi;
    kolom.push({
      id: "aksi",
      header: opsi.headerAksi ?? "Aksi",
      align: "center",
      className: opsi.classNameAksi,
      headerClassName: opsi.classNameAksi,
      cell: (p) => aksi(p),
    });
  }
  return kolom;
}
