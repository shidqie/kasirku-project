import { apiFetch } from "@/lib/api-client";

export type LaporanPreset =
  | "hari_ini"
  | "kemarin"
  | "7_hari"
  | "bulan_ini"
  | "tahun_ini"
  | "manual"
  | "semua";

export type LaporanMetode = "ALL" | "TUNAI" | "QRIS" | "KASBON" | "TRANSFER";
export type LaporanStatus =
  | "ALL"
  | "BERHASIL"
  | "PENDING"
  | "DIBATALKAN"
  | "REFUND";
export type LaporanStatusPiutang =
  | "ALL"
  | "BELUM_LUNAS"
  | "SEBAGIAN"
  | "LUNAS";
export type LaporanJenis = "penjualan" | "keuangan" | "persediaan" | "piutang";

export const DEFAULT_LAPORAN_QUERY: LaporanQueryParams = {
  preset: "bulan_ini",
  metode: "ALL",
  status: "ALL",
  statusPiutang: "ALL",
  sortProduk: "qty",
};

export interface LaporanQueryParams {
  preset?: LaporanPreset;
  dari?: string;
  sampai?: string;
  kasirId?: string;
  produkId?: string;
  kategori?: string;
  metode?: LaporanMetode;
  status?: LaporanStatus;
  statusPiutang?: LaporanStatusPiutang;
  sortProduk?: "qty" | "omzet";
}

export interface LaporanPeriode {
  preset: string;
  dari: string;
  sampai: string;
}

export interface LaporanOpsi {
  kasir: { id: string; nama: string; role: string }[];
  produk: { id: string; nama: string; kategori: string }[];
  kategori: string[];
}

export interface LaporanStatusRingkasan {
  berhasil: number;
  pending: number;
  dibatalkan: number;
  retur: number;
}

export interface LaporanRingkasanPenjualan {
  totalPenjualan: number;
  diskon: number;
  retur: number;
  penjualanBersih: number;
  hpp: number | null;
  hppTersedia: boolean;
  labaKotor: number | null;
  labaKotorTersedia: boolean;
  pengeluaranTercatat: number;
  labaBersih: number | null;
  labaBersihTersedia: boolean;
  jumlahTransaksi: number;
  rataRataTransaksi: number;
  penjualanKredit: number;
  penjualanLunas: number;
  penerimaanPenjualan: number;
  penerimaanPiutang: number;
  totalPenerimaanUang: number;
  status: LaporanStatusRingkasan;
}

export interface LaporanSeriesRow {
  kunci: string;
  penjualan: number;
  jumlahTransaksi: number;
  penerimaanUang: number;
}

export interface LaporanMetodeRow {
  metode: string;
  jumlahTransaksi: number;
  penjualan: number;
  retur: number;
  uangDiterima: number;
  penerimaanPiutang: number;
  totalPenerimaanUang: number;
}

export interface LaporanProdukTerlaris {
  produkId: string;
  namaProduk: string;
  namaSatuan: string;
  kategori: string;
  jumlahTerjual: number;
  stokKeluar: number;
  totalPenjualan: number;
  hpp: number;
  hppTersedia: boolean;
  hargaRataRata: number;
  labaKotor: number | null;
}

export interface LaporanTransaksiItem {
  namaProduk: string;
  qty: number;
  namaSatuan: string;
  harga: number;
  subtotal: number;
}

export interface LaporanTransaksiRow {
  id: string;
  kode: string;
  tanggal: string;
  kasir: string;
  kasirId: string;
  pelanggan: string;
  pelangganId: string | null;
  metodeBayar: string;
  paymentStatus: string;
  subtotal: number;
  diskon: number;
  total: number;
  jumlahItem: number;
  item: LaporanTransaksiItem[];
}

export interface LaporanPenjualanData {
  periode: LaporanPeriode;
  ringkasan: LaporanRingkasanPenjualan;
  pendapatan: {
    harian: LaporanSeriesRow[];
    mingguan: LaporanSeriesRow[];
    bulanan: LaporanSeriesRow[];
    tahunan: LaporanSeriesRow[];
    berdasarkanMetode: LaporanMetodeRow[];
  };
  produkTerlaris: LaporanProdukTerlaris[];
  transaksi: LaporanTransaksiRow[];
}

export interface LaporanKeuanganData {
  periode: LaporanPeriode;
  ringkasan: LaporanRingkasanPenjualan;
  transaksi: LaporanTransaksiRow[];
}

export interface LaporanPersediaanRow {
  produkId: string;
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  stokAwal: number;
  barangMasuk: number;
  barangKeluar: number;
  retur: number;
  penyesuaian: number;
  stokAkhir: number;
  stokMin: number;
  stokMenipis: boolean;
  stokHabis: boolean;
  hargaBeli: number;
  nilaiPersediaan: number;
}

export interface LaporanPergerakanStokRow {
  id: string;
  produkId: string;
  namaProduk: string;
  tipe: "SALDO_AWAL" | "MASUK" | "KELUAR" | "RETUR" | "PENYESUAIAN";
  jumlah: number;
  keterangan: string | null;
  referensiId: string | null;
  createdAt: string;
}

export interface LaporanPersediaanData {
  periode: LaporanPeriode;
  ringkasan: {
    totalNilaiPersediaan: number;
    totalProduk: number;
    totalStokAkhir: number;
    totalStokAwal: number;
    totalBarangMasuk: number;
    totalBarangKeluar: number;
    totalRetur: number;
    totalPenyesuaian: number;
    jumlahStokMenipis: number;
    jumlahStokHabis: number;
  };
  produk: LaporanPersediaanRow[];
  produkStokRendah: LaporanPersediaanRow[];
  pergerakan: LaporanPergerakanStokRow[];
}

export interface LaporanPembayaranPiutang {
  id: string;
  nomorPembayaran: string;
  tanggal: string;
  jumlah: number;
  metode: string;
  nomorReferensi: string | null;
  catatan: string | null;
  diterimaOleh: string;
}

export interface LaporanPiutangItem {
  id: string;
  namaItem: string;
  qty: number;
  harga: number;
  subtotal: number;
  terbayar: number;
  lunas: boolean;
  produkId: string | null;
  kategori: string | null;
}

export interface LaporanPiutangRow {
  id: string;
  kodeBon: string;
  pelangganId: string;
  namaPelanggan: string;
  teleponPelanggan: string | null;
  transaksiId: string | null;
  nomorTransaksi: string;
  tanggalTransaksi: string;
  tanggalBon: string;
  metodeTransaksi: string | null;
  kasir: string | null;
  jatuhTempo: string | null;
  totalTagihan: number;
  terbayar: number;
  sisa: number;
  status: string;
  catatan: string | null;
  diambilOleh: string | null;
  items: LaporanPiutangItem[];
  riwayatPembayaran: LaporanPembayaranPiutang[];
}

export interface LaporanPiutangData {
  periode: LaporanPeriode;
  ringkasan: {
    totalTagihan: number;
    totalTerbayar: number;
    totalSisa: number;
    jumlahBon: number;
    belumLunas: number;
    sebagian: number;
    lunas: number;
    jumlahPelangganBelumLunas: number;
  };
  piutang: LaporanPiutangRow[];
}

function toQuery(params: LaporanQueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function getBaseUrl() {
  return import.meta.env.VITE_API_URL || "/api";
}

export const laporanApi = {
  opsi() {
    return apiFetch<LaporanOpsi>("/laporan/opsi");
  },
  penjualan(params: LaporanQueryParams) {
    return apiFetch<LaporanPenjualanData>(`/laporan/penjualan${toQuery(params)}`);
  },
  keuangan(params: LaporanQueryParams) {
    return apiFetch<LaporanKeuanganData>(`/laporan/keuangan${toQuery(params)}`);
  },
  persediaan(params: LaporanQueryParams) {
    return apiFetch<LaporanPersediaanData>(
      `/laporan/persediaan${toQuery(params)}`
    );
  },
  piutang(params: LaporanQueryParams) {
    return apiFetch<LaporanPiutangData>(`/laporan/piutang${toQuery(params)}`);
  },
  async download(
    jenis: LaporanJenis,
    format: "csv" | "pdf",
    params: LaporanQueryParams
  ) {
    const token = localStorage.getItem("kasirku_token");
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries({
      ...params,
      jenis,
      format,
    })) {
      if (value === undefined || value === null || value === "") continue;
      search.set(key, String(value));
    }
    const res = await fetch(`${getBaseUrl()}/laporan/export?${search.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let message = `Ekspor gagal (${res.status})`;
      try {
        const body = await res.json();
        if (body?.message) message = body.message;
      } catch {
        // Respons error bukan JSON.
      }
      throw new Error(message);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `laporan-${jenis}.${format === "csv" ? "csv" : "html"}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
