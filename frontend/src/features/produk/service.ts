import { produkApi, type ApiProduk, type ProdukStatusFilter } from "./api";
import { buatNamaLengkapVarian, daftarSatuanJual } from "./utils";
import { mapGroup } from "./lib/produk-mapper";
import type { ProdukGroup } from "./types/produk-row.types";
import { normalisasiBarcode, ekstrakBarcodeDariTeks } from "@/lib/barcode";
import type { CartItem } from "@/stores/cart.store";
import type { Produk, SatuanJual } from "@/types";

/** Event lokal agar halaman lain di tab yang sama segera memuat ulang katalog. */
export const PRODUK_BERUBAH_EVENT = "kasirku:produk-berubah";

export function beritahuProdukBerubah() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PRODUK_BERUBAH_EVENT));
  }
}

export interface OpsiSatuan {
  produk: Produk;
  satuan: SatuanJual;
}

const petakanProduk = (
  p: Produk & { atribut?: string | null },
  induk?: Produk
): Produk => {
  const fotoInduk = induk?.foto ?? induk?.gambar ?? null;
  return {
    ...(p as Produk),
    nama: induk
      ? buatNamaLengkapVarian(induk.nama, p.atribut ?? p.nama)
      : p.nama,
    kategori: p.kategori || induk?.kategori || "Umum",
    merek: p.merek ?? induk?.merek ?? null,
    foto: p.foto ?? p.gambar ?? fotoInduk,
    gambar: p.gambar ?? p.foto ?? fotoInduk,
    indukId: p.indukId ?? induk?.id ?? null,
  };
};

/**
 * Ratakan produk server menjadi daftar produk yang bisa dijual di POS:
 * produk tunggal dipakai apa adanya, produk induk dipecah menjadi varian aktif.
 */
export function daftarProdukJual(daftar: readonly ApiProduk[]): Produk[] {
  return daftar.flatMap((p) => {
    if (p.aktif === false) return [];
    const varian = Array.isArray(p.varian) ? p.varian : [];
    if (varian.length === 0) return [petakanProduk(p)];
    return varian
      .filter((v) => v.aktif !== false)
      .map((v) => petakanProduk({ ...v, kategori: v.kategori || p.kategori }, p));
  });
}

/** Sumber tunggal data master produk (dipakai Produk & Harga dan halaman turunannya). */
export async function ambilMasterProduk(
  status: ProdukStatusFilter = "aktif"
): Promise<ProdukGroup[]> {
  const res = await produkApi.list(status);
  return (Array.isArray(res) ? res : []).map(mapGroup);
}

/** Ratakan baris produk yang bisa dijual dari master sesuai filter aktif. */
export function ratakanMasterAktif(groups: readonly ProdukGroup[]) {
  return groups.flatMap((g) =>
    g.induk.varianCount
      ? g.varian.filter((v) => v.aktif)
      : g.induk.aktif
        ? [g.induk]
        : []
  );
}

/** Ambil katalog POS langsung dari backend (satu-satunya sumber data produk). */
export async function ambilKatalogPos(): Promise<Produk[]> {
  const res = await produkApi.list("aktif");
  return daftarProdukJual(Array.isArray(res) ? res : []);
}

/** Cari produk & satuan jual yang cocok dengan hasil scan barcode/SKU. */
export function cariKandidatBarcode(
  produkList: readonly Produk[],
  rawCode: string
): OpsiSatuan[] {
  const normalized = normalisasiBarcode(rawCode);
  const extracted = ekstrakBarcodeDariTeks(rawCode) || normalized;
  const hasil: OpsiSatuan[] = [];

  for (const p of produkList) {
    if (p.aktif === false) continue;
    const units = daftarSatuanJual(p);
    for (const satuan of units) {
      if (
        satuan.barcode &&
        (satuan.barcode === extracted || satuan.barcode === normalized)
      ) {
        hasil.push({ produk: p, satuan });
      }
    }
    const cocokProduk =
      (p.barcode && (p.barcode === extracted || p.barcode === normalized)) ||
      p.sku.toLowerCase() === extracted.toLowerCase();
    if (cocokProduk && !hasil.some((h) => h.produk.id === p.id)) {
      const base = units.find((s) => s.isDasar) ?? units[0];
      if (base) hasil.push({ produk: p, satuan: base });
    }
  }

  return hasil;
}

/** Total stok satuan dasar yang sudah dipakai baris keranjang untuk satu produk. */
export function stokTerpakai(items: readonly CartItem[], produkId: string): number {
  return items
    .filter((i) => i.produk.id === produkId)
    .reduce((acc, i) => acc + i.qty * i.faktorKonversi, 0);
}

export interface PerubahanKeranjang {
  key: string;
  nama: string;
  jenis: "dihapus" | "harga" | "satuan" | "stok";
  pesan: string;
}

export interface HasilValidasiKeranjang {
  items: CartItem[];
  perubahan: PerubahanKeranjang[];
  subtotalLama: number;
  subtotalBaru: number;
}

const kunciBaris = (produkId: string, satuanJualId: string | undefined, harga: number) =>
  `${produkId}::${satuanJualId ?? "dasar"}::${harga}`;

const rupiah = (n: number) => `Rp${Math.max(0, Math.round(n)).toLocaleString("id-ID")}`;

/**
 * Cocokkan isi keranjang dengan katalog terbaru dari server:
 * perbarui harga/satuan/stok, keluarkan produk yang dihapus/nonaktif, dan
 * sesuaikan jumlah agar stok satuan dasar tidak terlampaui.
 */
export function validasiKeranjang(
  items: readonly CartItem[],
  katalog: readonly Produk[]
): HasilValidasiKeranjang {
  const map = new Map(katalog.map((p) => [p.id, p]));
  const perubahan: PerubahanKeranjang[] = [];
  const subtotalLama = items.reduce((acc, i) => acc + i.hargaSatuan * i.qty, 0);
  const hasil: CartItem[] = [];

  for (const item of items) {
    const produk = map.get(item.produk.id);
    if (!produk) {
      perubahan.push({
        key: item.key,
        nama: item.produk.nama,
        jenis: "dihapus",
        pesan: `${item.produk.nama} sudah dihapus atau tidak aktif sehingga dikeluarkan dari keranjang.`,
      });
      continue;
    }

    const units = daftarSatuanJual(produk);
    const satuan = item.satuanJualId
      ? units.find((u) => u.id === item.satuanJualId)
      : units.find((u) => u.nama.toLowerCase() === item.namaSatuan.toLowerCase());
    if (!satuan) {
      perubahan.push({
        key: item.key,
        nama: produk.nama,
        jenis: "satuan",
        pesan: `Satuan ${item.namaSatuan} untuk ${produk.nama} tidak tersedia lagi.`,
      });
      continue;
    }

    if (satuan.nama !== item.namaSatuan || satuan.faktorKonversi !== item.faktorKonversi) {
      perubahan.push({
        key: item.key,
        nama: produk.nama,
        jenis: "satuan",
        pesan: `Satuan ${produk.nama} berubah dari ${item.namaSatuan} (isi ${item.faktorKonversi}) menjadi ${satuan.nama} (isi ${satuan.faktorKonversi}).`,
      });
    }

    if (satuan.hargaJual !== item.hargaSatuan) {
      perubahan.push({
        key: item.key,
        nama: produk.nama,
        jenis: "harga",
        pesan: `Harga ${produk.nama} (${satuan.nama}) berubah dari ${rupiah(
          item.hargaSatuan
        )} menjadi ${rupiah(satuan.hargaJual)}.`,
      });
    }

    const satuanId = satuan.id || undefined;
    hasil.push({
      ...item,
      key: kunciBaris(produk.id, satuanId, satuan.hargaJual),
      produk,
      satuanJualId: satuanId,
      namaSatuan: satuan.nama,
      faktorKonversi: satuan.faktorKonversi,
      hargaSatuan: satuan.hargaJual,
    });
  }

  // Gabungkan baris yang setelah pembaruan menjadi produk+satuan+harga sama.
  const merged = new Map<string, CartItem>();
  for (const item of hasil) {
    const prev = merged.get(item.key);
    if (prev) merged.set(item.key, { ...prev, qty: prev.qty + item.qty });
    else merged.set(item.key, item);
  }

  // Validasi stok satuan dasar per produk berurutan.
  const sisaStok = new Map<string, number>();
  const finalItems: CartItem[] = [];
  for (const item of merged.values()) {
    const produk = item.produk;
    const sisa = sisaStok.get(produk.id) ?? produk.stok;
    const maxQty = item.faktorKonversi > 0 ? Math.floor(Math.max(0, sisa) / item.faktorKonversi) : 0;
    if (maxQty <= 0) {
      perubahan.push({
        key: item.key,
        nama: produk.nama,
        jenis: "stok",
        pesan: `Stok ${produk.nama} (${item.namaSatuan}) tidak mencukupi sehingga dikeluarkan dari keranjang.`,
      });
      continue;
    }
    if (item.qty > maxQty) {
      perubahan.push({
        key: item.key,
        nama: produk.nama,
        jenis: "stok",
        pesan: `Stok ${produk.nama} tidak mencukupi; jumlah ${item.namaSatuan} disesuaikan dari ${item.qty} menjadi ${maxQty}.`,
      });
      const next = { ...item, qty: maxQty };
      finalItems.push(next);
      sisaStok.set(produk.id, sisa - maxQty * item.faktorKonversi);
      continue;
    }
    finalItems.push(item);
    sisaStok.set(produk.id, sisa - item.qty * item.faktorKonversi);
  }

  const subtotalBaru = finalItems.reduce((acc, i) => acc + i.hargaSatuan * i.qty, 0);
  return { items: finalItems, perubahan, subtotalLama, subtotalBaru };
}
