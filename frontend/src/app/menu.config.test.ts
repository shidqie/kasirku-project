import { describe, expect, it } from "vitest";
import {
  canAccessMenuItem,
  getVisibleMenuGroups,
  getMenuItem,
  QUICK_ACTION_ITEMS,
} from "@/app/menu.config";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import type { Role, User } from "@/types";

const ownerPerms = ["*"];
const adminPerms = [
  PERMISSIONS.dashboardRead,
  PERMISSIONS.transaksiRead,
  PERMISSIONS.transaksiCreate,
  PERMISSIONS.qrisCreate,
  PERMISSIONS.qrisVerify,
  PERMISSIONS.produkRead,
  PERMISSIONS.produkUpdate,
  PERMISSIONS.hargaRead,
  PERMISSIONS.hargaUpdate,
  PERMISSIONS.hargaHistoryRead,
  PERMISSIONS.pelangganRead,
  PERMISSIONS.piutangRead,
  PERMISSIONS.piutangCreate,
  PERMISSIONS.piutangPay,
  PERMISSIONS.penggunaRead,
  PERMISSIONS.pengaturanRead,
];
const kasirPerms = [
  PERMISSIONS.dashboardRead,
  PERMISSIONS.transaksiRead,
  PERMISSIONS.transaksiCreate,
  PERMISSIONS.qrisCreate,
  PERMISSIONS.produkRead,
  PERMISSIONS.hargaRead,
  PERMISSIONS.hargaHistoryRead,
  PERMISSIONS.pelangganRead,
  PERMISSIONS.piutangRead,
  PERMISSIONS.piutangCreate,
  PERMISSIONS.piutangPay,
  PERMISSIONS.kasirClose,
];

function user(role: Role, permissions: string[]): User {
  return {
    id: `${role.toLowerCase()}-1`,
    email: `${role.toLowerCase()}@kasirku.id`,
    nama: role,
    role,
    permissions,
  };
}

const pathsFor = (u: User) =>
  getVisibleMenuGroups(u).flatMap((g) => g.items.map((i) => i.path));

describe("Menu config berbasis izin", () => {
  it("tanpa sesi semua menu ber-access ditolak", () => {
    expect(canAccessMenuItem(getMenuItem("/produk"), null)).toBe(false);
    expect(getVisibleMenuGroups(null).flatMap((g) => g.items)).toHaveLength(0);
    expect(canAccessMenuItem(getMenuItem("/profil"), null)).toBe(false);
  });

  it("OWNER melihat semua menu termasuk pengguna, menu tersembunyi tetap tersembunyi", () => {
    const owner = user("OWNER", ownerPerms);
    const paths = pathsFor(owner);
    expect(paths).toContain("/pengaturan/pengguna");
    expect(paths).toContain("/verifikasi-pembayaran");
    expect(paths).not.toContain("/admin/verifikasi");
    expect(hasPermission(owner, "apa.saja")).toBe(true);
  });

  it("KASIR melihat produk/harga/transaksi tanpa halaman pengguna atau verifikasi pembayaran", () => {
    const kasir = user("KASIR", kasirPerms);
    const paths = pathsFor(kasir);
    expect(paths).toContain("/produk");
    expect(paths).toContain("/harga");
    expect(paths).toContain("/kasir");
    expect(paths).not.toContain("/pengaturan/pengguna");
    expect(paths).not.toContain("/verifikasi-pembayaran");
    expect(canAccessMenuItem(getMenuItem("/pengaturan/pengguna"), kasir)).toBe(false);
  });

  it("Quick Action mengikuti izin tiap aksi", () => {
    const kasir = user("KASIR", kasirPerms);
    const allowed = QUICK_ACTION_ITEMS.filter((ref) =>
      (ref.access?.permissions ?? []).every((p) => hasPermission(kasir, p))
    ).map((ref) => ref.id);
    expect(allowed).toEqual([
      "quick-qris",
      "tambah-piutang",
      "cek-harga",
      "pos-kasir",
    ]);

    const bacaSaja = user("KASIR", [PERMISSIONS.produkRead]);
    const allowedBaca = QUICK_ACTION_ITEMS.filter((ref) =>
      (ref.access?.permissions ?? []).every((p) => hasPermission(bacaSaja, p))
    ).map((ref) => ref.id);
    expect(allowedBaca).toEqual(["cek-harga"]);
  });

  it("ADMIN dengan izin eksplisit lolos menu yang diizinkan", () => {
    const admin = user("ADMIN", adminPerms);
    const paths = pathsFor(admin);
    expect(paths).toContain("/pengaturan/pengguna");
    expect(paths).toContain("/verifikasi-pembayaran");
  });
});
