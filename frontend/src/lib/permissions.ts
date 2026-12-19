import { User } from "@/types";

/**
 * Katalog izin granular — cermin dari backend `shared/permissions.ts`.
 * Format: `<modul>.<aksi>`.
 */
export const PERMISSIONS = {
  dashboardRead: "dashboard.read",
  transaksiRead: "transaksi.read",
  transaksiCreate: "transaksi.create",
  transaksiCancel: "transaksi.cancel",
  qrisCreate: "qris.create",
  qrisVerify: "qris.verify",
  produkRead: "produk.read",
  produkCreate: "produk.create",
  produkUpdate: "produk.update",
  produkDelete: "produk.delete",
  produkActivate: "produk.activate",
  hargaRead: "harga.read",
  hargaUpdate: "harga.update",
  hargaHistoryRead: "harga.history.read",
  kategoriRead: "kategori.read",
  kategoriCreate: "kategori.create",
  kategoriUpdate: "kategori.update",
  kategoriDelete: "kategori.delete",
  satuanRead: "satuan.read",
  satuanCreate: "satuan.create",
  satuanUpdate: "satuan.update",
  satuanDelete: "satuan.delete",
  stokRead: "stok.read",
  stokUpdate: "stok.update",
  stokOpname: "stok.opname",
  supplierRead: "supplier.read",
  supplierCreate: "supplier.create",
  supplierUpdate: "supplier.update",
  supplierDelete: "supplier.delete",
  dokumenStokRead: "dokumenstok.read",
  dokumenStokCreate: "dokumenstok.create",
  pelangganRead: "pelanggan.read",
  pelangganCreate: "pelanggan.create",
  pelangganUpdate: "pelanggan.update",
  pelangganDelete: "pelanggan.delete",
  piutangRead: "piutang.read",
  piutangCreate: "piutang.create",
  piutangPay: "piutang.pay",
  kasirClose: "kasir.close",
  laporanPenjualanRead: "laporan.penjualan.read",
  laporanKeuanganRead: "laporan.keuangan.read",
  laporanPersediaanRead: "laporan.persediaan.read",
  laporanPiutangRead: "laporan.piutang.read",
  penggunaRead: "pengguna.read",
  penggunaCreate: "pengguna.create",
  penggunaUpdate: "pengguna.update",
  penggunaDelete: "pengguna.delete",
  peranManage: "peran.manage",
  pengaturanRead: "pengaturan.read",
  pengaturanUpdate: "pengaturan.update",
  auditRead: "audit.read",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export function hasPermission(user: User | null, perm: string): boolean {
  if (!user) return false;
  if (user.role === "OWNER" || user.permissions.includes("*")) return true;
  return user.permissions.includes(perm);
}

export function hasAnyPermission(
  user: User | null,
  permissions: string[]
): boolean {
  return permissions.some((perm) => hasPermission(user, perm));
}

export function hasAllPermissions(
  user: User | null,
  permissions: string[]
): boolean {
  return permissions.every((perm) => hasPermission(user, perm));
}
