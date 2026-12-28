import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { Role, User } from "@/types";
import { NavIconName } from "@/components/ui/nav-icons";

export interface MenuAccess {
  roles?: Role[];
  permissions?: string[];
}

export interface MenuItem {
  id: string;
  /** Label pada menu/sidebar. */
  label: string;
  /** Judul halaman pada Header. */
  title: string;
  path: string;
  icon: NavIconName;
  /** Disembunyikan dari daftar menu, tetapi tetap dipakai router. */
  hiddenInMenu?: boolean;
  /** Menu masih dalam pengembangan: tetap tampil, tetapi tidak dapat diklik. */
  disabled?: boolean;
  /** Pengaturan hak akses menu. */
  access?: MenuAccess;
}

export interface MenuGroup {
  title: string;
  items: MenuItem[];
}

export const MENU_GROUPS: MenuGroup[] = [
  {
    title: "Akun",
    items: [
      {
        id: "profil",
        label: "Profil Saya",
        title: "Profil Saya",
        path: "/profil",
        icon: "profil",
      },
    ],
  },
  {
    title: "Utama",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        title: "Dashboard",
        path: "/",
        icon: "home",
        access: { permissions: [PERMISSIONS.dashboardRead] },
      },
    ],
  },
  {
    title: "Transaksi",
    items: [
      {
        id: "kasir",
        label: "Kasir",
        title: "Kasir",
        path: "/kasir",
        icon: "pos",
        access: { permissions: [PERMISSIONS.transaksiCreate] },
      },
      {
        id: "qris",
        label: "Quick QRIS",
        title: "Quick QRIS",
        path: "/qris",
        icon: "qrisCepat",
        access: { permissions: [PERMISSIONS.qrisCreate] },
      },
      {
        id: "verifikasi-pembayaran",
        label: "Verifikasi Pembayaran",
        title: "Verifikasi Pembayaran",
        path: "/verifikasi-pembayaran",
        icon: "verifikasiPembayaran",
        access: { permissions: [PERMISSIONS.qrisVerify] },
      },
      {
        id: "riwayat",
        label: "Riwayat Transaksi",
        title: "Riwayat Transaksi",
        path: "/riwayat",
        icon: "riwayat",
        access: { permissions: [PERMISSIONS.transaksiRead] },
      },
      {
        id: "tutup-kasir",
        label: "Tutup Kasir",
        title: "Tutup Kasir",
        path: "/tutup-kasir",
        icon: "tutupKasir",
        access: { permissions: [PERMISSIONS.kasirClose] },
      },
    ],
  },
  {
    title: "Pelanggan",
    items: [
      {
        id: "pelanggan",
        label: "Daftar Pelanggan",
        title: "Daftar Pelanggan",
        path: "/pelanggan",
        icon: "pelanggan",
        access: { permissions: [PERMISSIONS.pelangganRead] },
      },
      {
        id: "piutang",
        label: "Daftar Piutang",
        title: "Piutang",
        path: "/piutang",
        icon: "piutang",
        access: { permissions: [PERMISSIONS.piutangRead] },
      },
    ],
  },
  {
    title: "Produk",
    items: [
      {
        id: "produk",
        label: "Produk & Harga",
        title: "Produk & Harga",
        path: "/produk",
        icon: "produk",
        access: { permissions: [PERMISSIONS.produkRead] },
      },
      {
        id: "harga",
        label: "Perubahan Harga",
        title: "Perubahan Harga",
        path: "/harga",
        icon: "harga",
        access: { permissions: [PERMISSIONS.hargaRead] },
      },
      {
        id: "satuan",
        label: "Satuan & Konversi",
        title: "Satuan & Konversi",
        path: "/satuan",
        icon: "satuan",
        access: { permissions: [PERMISSIONS.satuanRead] },
      },
      {
        id: "kategori",
        label: "Kategori Produk",
        title: "Kategori Produk",
        path: "/kategori",
        icon: "kategori",
        access: { permissions: [PERMISSIONS.kategoriRead] },
      },
      {
        id: "promo",
        label: "Aturan Promo",
        title: "Aturan Promo",
        path: "/promo",
        icon: "promo",
        access: { permissions: [PERMISSIONS.produkRead] },
      },
    ],
  },
  {
    title: "Persediaan",
    items: [
      {
        id: "stok",
        label: "Stok Barang",
        title: "Stok Barang",
        path: "/persediaan/stok",
        icon: "stok",
        access: { permissions: [PERMISSIONS.stokRead] },
      },
      {
        id: "stok-opname",
        label: "Stok Opname",
        title: "Stok Opname",
        path: "/persediaan/stok-opname",
        icon: "stokOpname",
        access: { permissions: [PERMISSIONS.stokOpname] },
      },
      {
        id: "barang-masuk-keluar",
        label: "Barang Masuk & Keluar",
        title: "Barang Masuk & Keluar",
        path: "/persediaan/barang-masuk-keluar",
        icon: "barangMasuk",
        access: { permissions: [PERMISSIONS.dokumenStokRead] },
      },
      {
        id: "supplier",
        label: "Supplier",
        title: "Supplier",
        path: "/persediaan/supplier",
        icon: "supplier",
        access: { permissions: [PERMISSIONS.supplierRead] },
      },
    ],
  },
  {
    title: "Laporan",
    items: [
      {
        id: "laporan-penjualan",
        label: "Laporan Penjualan",
        title: "Laporan Penjualan",
        path: "/laporan/penjualan",
        icon: "laporan",
        access: { permissions: [PERMISSIONS.laporanPenjualanRead] },
      },
      {
        id: "laporan-keuangan",
        label: "Laporan Keuangan",
        title: "Laporan Keuangan",
        path: "/laporan/keuangan",
        icon: "laporanKeuangan",
        access: { permissions: [PERMISSIONS.laporanKeuanganRead] },
      },
      {
        id: "laporan-persediaan",
        label: "Laporan Persediaan",
        title: "Laporan Persediaan",
        path: "/laporan/persediaan",
        icon: "laporanPersediaan",
        access: { permissions: [PERMISSIONS.laporanPersediaanRead] },
      },
      {
        id: "laporan-piutang",
        label: "Laporan Piutang",
        title: "Laporan Piutang",
        path: "/laporan/piutang",
        icon: "laporanPiutang",
        access: { permissions: [PERMISSIONS.laporanPiutangRead] },
      },
    ],
  },
  {
    title: "Keamanan Akun",
    items: [
      {
        id: "ubah-password",
        label: "Ubah Password",
        title: "Ubah Password",
        path: "/keamanan/password",
        icon: "ubahPassword",
      },
      {
        id: "lupa-password",
        label: "Lupa Kata Sandi",
        title: "Lupa Kata Sandi",
        path: "/keamanan/lupa-password",
        icon: "lupaPassword",
      },
      {
        id: "atur-pin",
        label: "Atur PIN",
        title: "Atur PIN",
        path: "/keamanan/pin",
        icon: "aturPin",
      },
      {
        id: "riwayat-login",
        label: "Riwayat Login",
        title: "Riwayat Login",
        path: "/keamanan/riwayat",
        icon: "riwayatLogin",
      },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      {
        id: "verifikasi-registrasi",
        label: "Verifikasi Registrasi",
        title: "Verifikasi Registrasi",
        path: "/admin/verifikasi",
        icon: "pengguna",
        hiddenInMenu: true,
        access: { permissions: [PERMISSIONS.penggunaRead] },
      },
      {
        id: "pengguna-peran",
        label: "Pengguna & Peran",
        title: "Pengguna & Peran",
        path: "/pengaturan/pengguna",
        icon: "pengguna",
        access: { permissions: [PERMISSIONS.penggunaRead] },
      },
      {
        id: "profil-toko",
        label: "Profil Toko",
        title: "Profil Toko",
        path: "/pengaturan/toko",
        icon: "toko",
        access: { permissions: [PERMISSIONS.pengaturanRead] },
      },
      {
        id: "metode-pembayaran",
        label: "Metode Pembayaran",
        title: "Metode Pembayaran",
        path: "/pengaturan/pembayaran",
        icon: "pembayaran",
        access: { permissions: [PERMISSIONS.pengaturanRead] },
      },
      {
        id: "perangkat",
        label: "Perangkat & Printer",
        title: "Perangkat & Printer",
        path: "/pengaturan/perangkat",
        icon: "perangkat",
        access: { permissions: [PERMISSIONS.pengaturanRead] },
      },
      {
        id: "preferensi",
        label: "Preferensi Sistem",
        title: "Preferensi Sistem",
        path: "/pengaturan/preferensi",
        icon: "preferensi",
        access: { permissions: [PERMISSIONS.pengaturanRead] },
      },
      {
        id: "backup",
        label: "Backup & Restore",
        title: "Backup & Restore",
        path: "/pengaturan/backup",
        icon: "backup",
        access: { permissions: [PERMISSIONS.pengaturanRead] },
      },
    ],
  },
  {
    title: "Mobile",
    items: [
      {
        id: "menu-lainnya",
        label: "Menu Lainnya",
        title: "Menu Lainnya",
        path: "/menu-lainnya",
        icon: "lainnya",
        hiddenInMenu: true,
      },
    ],
  },
];

export const MENU_ITEMS: MenuItem[] = MENU_GROUPS.flatMap(
  (group) => group.items
);

export const MENU_BY_PATH = new Map(
  MENU_ITEMS.map((item) => [item.path, item])
);

export function getMenuItem(path: string): MenuItem {
  const item = MENU_BY_PATH.get(path);

  if (!item) {
    throw new Error(`Menu item tidak ditemukan untuk path: ${path}`);
  }

  return item;
}

export function resolvePageTitle(pathname: string): string {
  if (pathname.startsWith("/piutang/")) {
    return "Detail Kasbon Pelanggan";
  }
  if (pathname === "/admin/verifikasi") {
    return "Verifikasi Registrasi";
  }
  if (pathname.startsWith("/admin/verifikasi/")) {
    return "Detail Pendaftar";
  }

  return MENU_BY_PATH.get(pathname)?.title ?? "Kasirku";
}

export function canAccessMenuItem(
  item: MenuItem,
  user: User | null
): boolean {
  if (!user) return false;
  if (!item.access) return true;
  // OWNER selalu punya akses penuh (wildcard `*`).
  if (user.role === "OWNER") return true;

  const roleRule = item.access.roles?.length
    ? item.access.roles.includes(user.role)
    : null;
  const permissionRule = item.access.permissions?.length
    ? item.access.permissions.every((perm) => hasPermission(user, perm))
    : null;

  if (roleRule !== null && permissionRule !== null) {
    return roleRule || permissionRule;
  }
  if (roleRule !== null) return roleRule;
  if (permissionRule !== null) return permissionRule;
  return true;
}

/** Daftar grup menu yang boleh diakses pengguna (menu tersembunyi tidak ikut). */
export function getVisibleMenuGroups(user: User | null): MenuGroup[] {
  return MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.hiddenInMenu && canAccessMenuItem(item, user)
    ),
  })).filter((group) => group.items.length > 0);
}

export interface NavRef {
  path: string;
  label: string;
  /** ID stabil untuk aksi navigasi (hindari pencocokan label). */
  id?: string;
  access?: MenuAccess;
}

/** Empat item tetap di kiri/kanan tombol Quick Action. */
export const BOTTOM_NAV_ITEMS: NavRef[] = [
  { id: "beranda", path: "/", label: "Beranda" },
  { id: "piutang", path: "/piutang", label: "Daftar Piutang" },
  { id: "produk", path: "/produk", label: "Produk & Harga" },
  { id: "menu-lainnya", path: "/menu-lainnya", label: "Menu Lainnya" },
];

export const QUICK_ACTION_ITEMS: NavRef[] = [
  {
    id: "quick-qris",
    path: "/qris",
    label: "Quick\nQRIS",
    access: { permissions: [PERMISSIONS.qrisCreate] },
  },
  {
    id: "tambah-piutang",
    path: "/piutang",
    label: "Tambah\nPiutang",
    access: { permissions: [PERMISSIONS.piutangCreate] },
  },
  {
    id: "cek-harga",
    path: "/produk",
    label: "Cek\nHarga",
    access: { permissions: [PERMISSIONS.produkRead] },
  },
  {
    id: "pos-kasir",
    path: "/kasir",
    label: "POS\nKasir",
    access: { permissions: [PERMISSIONS.transaksiCreate] },
  },
];
