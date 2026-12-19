import { Role } from "@prisma/client";

/**
 * Katalog izin granular Kasirku (satu sumber untuk backend).
 * Format permission: `<modul>.<aksi>`.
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

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

/** Matriks izin peran. OWNER selalu wildcard, ADMIN & KASIR eksplisit. */
export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  [Role.OWNER]: ["*"],
  [Role.ADMIN]: [
    PERMISSIONS.dashboardRead,
    PERMISSIONS.transaksiRead,
    PERMISSIONS.transaksiCreate,
    PERMISSIONS.transaksiCancel,
    PERMISSIONS.qrisCreate,
    PERMISSIONS.qrisVerify,
    PERMISSIONS.produkRead,
    PERMISSIONS.produkCreate,
    PERMISSIONS.produkUpdate,
    PERMISSIONS.produkDelete,
    PERMISSIONS.produkActivate,
    PERMISSIONS.hargaRead,
    PERMISSIONS.hargaUpdate,
    PERMISSIONS.hargaHistoryRead,
    PERMISSIONS.kategoriRead,
    PERMISSIONS.kategoriCreate,
    PERMISSIONS.kategoriUpdate,
    PERMISSIONS.kategoriDelete,
    PERMISSIONS.satuanRead,
    PERMISSIONS.satuanCreate,
    PERMISSIONS.satuanUpdate,
    PERMISSIONS.satuanDelete,
    PERMISSIONS.stokRead,
    PERMISSIONS.stokUpdate,
    PERMISSIONS.stokOpname,
    PERMISSIONS.supplierRead,
    PERMISSIONS.supplierCreate,
    PERMISSIONS.supplierUpdate,
    PERMISSIONS.supplierDelete,
    PERMISSIONS.dokumenStokRead,
    PERMISSIONS.dokumenStokCreate,
    PERMISSIONS.pelangganRead,
    PERMISSIONS.pelangganCreate,
    PERMISSIONS.pelangganUpdate,
    PERMISSIONS.pelangganDelete,
    PERMISSIONS.piutangRead,
    PERMISSIONS.piutangCreate,
    PERMISSIONS.piutangPay,
    PERMISSIONS.kasirClose,
    PERMISSIONS.laporanPenjualanRead,
    PERMISSIONS.laporanKeuanganRead,
    PERMISSIONS.laporanPersediaanRead,
    PERMISSIONS.laporanPiutangRead,
    PERMISSIONS.penggunaRead,
    PERMISSIONS.penggunaCreate,
    PERMISSIONS.penggunaUpdate,
    PERMISSIONS.penggunaDelete,
    PERMISSIONS.peranManage,
    PERMISSIONS.pengaturanRead,
    PERMISSIONS.pengaturanUpdate,
    PERMISSIONS.auditRead,
  ],
  [Role.KASIR]: [
    PERMISSIONS.dashboardRead,
    PERMISSIONS.transaksiRead,
    PERMISSIONS.transaksiCreate,
    PERMISSIONS.qrisCreate,
    PERMISSIONS.produkRead,
    PERMISSIONS.hargaRead,
    PERMISSIONS.hargaHistoryRead,
    PERMISSIONS.kategoriRead,
    PERMISSIONS.satuanRead,
    PERMISSIONS.stokRead,
    PERMISSIONS.supplierRead,
    PERMISSIONS.dokumenStokRead,
    PERMISSIONS.pelangganRead,
    PERMISSIONS.pelangganCreate,
    PERMISSIONS.piutangRead,
    PERMISSIONS.piutangCreate,
    PERMISSIONS.piutangPay,
    PERMISSIONS.kasirClose,
  ],
};

export function permissionsForRole(role: Role): string[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

/** Cek izin; wildcard `*` selalu diizinkan (OWNER). */
export function hasPermission(
  permissions: string[] | undefined | null,
  permission: string
): boolean {
  if (!permissions) return false;
  return permissions.includes("*") || permissions.includes(permission);
}

export function hasAllPermissions(
  permissions: string[] | undefined | null,
  required: string[]
): boolean {
  return required.every((p) => hasPermission(permissions, p));
}

export function hasAnyPermission(
  permissions: string[] | undefined | null,
  required: string[]
): boolean {
  return required.some((p) => hasPermission(permissions, p));
}

/** Peran yang boleh mengelola akun OWNER. */
export const OWNER_MANAGER_ROLES: Role[] = [Role.OWNER];
