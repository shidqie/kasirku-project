import { hasPermission } from "@/lib/permissions";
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
  /** TODO: isi setelah aturan peran disepakati. */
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
      { id: "profil", label: "Profil Saya", title: "Profil Saya", path: "/profil", icon: "profil" },
    ],
  },
  {
    title: "Utama",
    items: [{ id: "dashboard", label: "Dashboard", title: "Dashboard", path: "/", icon: "home" }],
  },
  {
    title: "Transaksi",
    items: [
      { id: "kasir", label: "Kasir", title: "Kasir", path: "/kasir", icon: "pos" },
      { id: "qris", label: "Quick QRIS", title: "Quick QRIS", path: "/qris", icon: "qris" },
      { id: "verifikasi-pembayaran", label: "Verifikasi Pembayaran", title: "Verifikasi Pembayaran", path: "/verifikasi-pembayaran", icon: "qris" },
      { id: "riwayat", label: "Riwayat Transaksi", title: "Riwayat Transaksi", path: "/riwayat", icon: "riwayat" },
      { id: "tutup-kasir", label: "Tutup Kasir", title: "Tutup Kasir", path: "/tutup-kasir", icon: "tutupKasir" },
    ],
  },
  {
    title: "Pelanggan",
    items: [
      { id: "pelanggan", label: "Daftar Pelanggan", title: "Daftar Pelanggan", path: "/pelanggan", icon: "pelanggan" },
      { id: "piutang", label: "Piutang", title: "Piutang", path: "/piutang", icon: "piutang" },
    ],
  },
  {
    title: "Produk",
    items: [
      { id: "produk", label: "Produk & Harga", title: "Produk & Harga", path: "/produk", icon: "produk", disabled: true },
      { id: "harga", label: "Perubahan Harga", title: "Perubahan Harga", path: "/harga", icon: "harga", disabled: true },
      { id: "satuan", label: "Satuan & Konversi", title: "Satuan & Konversi", path: "/satuan", icon: "satuan", disabled: true },
      { id: "kategori", label: "Kategori Produk", title: "Kategori Produk", path: "/kategori", icon: "kategori", disabled: true },
      { id: "promo", label: "Aturan Promo", title: "Aturan Promo", path: "/promo", icon: "promo", disabled: true },
    ],
  },
  {
    title: "Persediaan",
    items: [
      { id: "stok", label: "Stok Barang", title: "Stok Barang", path: "/stok", icon: "stok", disabled: true },
      { id: "stok-opname", label: "Stok Opname", title: "Stok Opname", path: "/stok/opname", icon: "stokOpname", disabled: true },
      { id: "barang-masuk", label: "Barang Masuk", title: "Barang Masuk", path: "/stok/masuk", icon: "barangMasuk", disabled: true },
      { id: "barang-keluar", label: "Barang Keluar", title: "Barang Keluar", path: "/stok/keluar", icon: "barangKeluar", disabled: true },
      { id: "supplier", label: "Supplier", title: "Supplier", path: "/supplier", icon: "supplier", disabled: true },
    ],
  },
  {
    title: "Laporan",
    items: [
      { id: "laporan-penjualan", label: "Laporan Penjualan", title: "Laporan Penjualan", path: "/laporan/penjualan", icon: "laporan", disabled: true },
      { id: "laporan-keuangan", label: "Laporan Keuangan", title: "Laporan Keuangan", path: "/laporan/keuangan", icon: "laporanKeuangan", disabled: true },
      { id: "laporan-persediaan", label: "Laporan Persediaan", title: "Laporan Persediaan", path: "/laporan/persediaan", icon: "laporanPersediaan", disabled: true },
      { id: "laporan-piutang", label: "Laporan Piutang", title: "Laporan Piutang", path: "/laporan/piutang", icon: "laporanPiutang", disabled: true },
    ],
  },
  {
    title: "Keamanan Akun",
    items: [
      { id: "ubah-password", label: "Ubah Password", title: "Ubah Password", path: "/keamanan/password", icon: "ubahPassword", disabled: true },
      { id: "atur-pin", label: "Atur PIN", title: "Atur PIN", path: "/keamanan/pin", icon: "aturPin", disabled: true },
      { id: "riwayat-login", label: "Riwayat Login", title: "Riwayat Login", path: "/keamanan/riwayat", icon: "riwayatLogin", disabled: true },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      { id: "pengguna-peran", label: "Pengguna & Peran", title: "Pengguna & Peran", path: "/pengaturan/pengguna", icon: "pengguna", disabled: true },
      { id: "profil-toko", label: "Profil Toko", title: "Profil Toko", path: "/pengaturan/toko", icon: "toko", disabled: true },
      { id: "metode-pembayaran", label: "Metode Pembayaran", title: "Metode Pembayaran", path: "/pengaturan/pembayaran", icon: "pembayaran" },
      { id: "perangkat", label: "Perangkat & Printer", title: "Perangkat & Printer", path: "/pengaturan/perangkat", icon: "perangkat", disabled: true },
      { id: "preferensi", label: "Preferensi Sistem", title: "Preferensi Sistem", path: "/pengaturan/preferensi", icon: "preferensi", disabled: true },
      { id: "backup", label: "Backup & Restore", title: "Backup & Restore", path: "/pengaturan/backup", icon: "backup", disabled: true },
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

export const MENU_ITEMS: MenuItem[] = MENU_GROUPS.flatMap((group) => group.items);

export const MENU_BY_PATH = new Map(MENU_ITEMS.map((item) => [item.path, item]));

export function getMenuItem(path: string): MenuItem {
  const item = MENU_BY_PATH.get(path);
  if (!item) {
    throw new Error(`Menu item tidak ditemukan untuk path: ${path}`);
  }
  return item;
}

export function resolvePageTitle(pathname: string): string {
  if (pathname.startsWith("/piutang/")) return "Detail Bon Pelanggan";
  return MENU_BY_PATH.get(pathname)?.title ?? "Kasirku";
}

export function canAccessMenuItem(item: MenuItem, user: User | null): boolean {
  if (!item.access) return true;
  if (!user) return false;
  if (user.role === "OWNER") return true;

  const roleAllowed = item.access.roles?.includes(user.role) ?? false;
  const permissionsAllowed =
    item.access.permissions?.every((perm) => hasPermission(user, perm)) ?? false;

  return roleAllowed || permissionsAllowed;
}

export interface NavRef {
  path: string;
  label: string;
}

/** Empat item tetap di kiri/kanan tombol Quick Action. */
export const BOTTOM_NAV_ITEMS: NavRef[] = [
  { path: "/", label: "Beranda" },
  { path: "/riwayat", label: "Riwayat" },
  { path: "/piutang", label: "Piutang" },
  { path: "/menu-lainnya", label: "Menu Lainnya" },
];

/** Item yang muncul melengkung dari tombol Quick Action. */
export const QUICK_ACTION_ITEMS: NavRef[] = [
  { path: "/qris", label: "Quick\nQRIS" },
  { path: "/piutang", label: "Tambah\nPiutang" },
  { path: "/harga", label: "Cek\nHarga" },
  { path: "/kasir", label: "POS\nKasir" },
];
