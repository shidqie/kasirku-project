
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
      },
    ],
  },
  {
    title: "Admin",
    items: [
      {
        id: "verifikasi-registrasi",
        label: "Verifikasi Registrasi",
        title: "Verifikasi Registrasi",
        path: "/admin/verifikasi",
        icon: "pengguna",
        access: { roles: ["ADMIN"] },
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
      },
      {
        id: "qris",
        label: "Quick QRIS",
        title: "Quick QRIS",
        path: "/qris",
        icon: "qris",
      },
      {
        id: "verifikasi-pembayaran",
        label: "Verifikasi Pembayaran",
        title: "Verifikasi Pembayaran",
        path: "/verifikasi-pembayaran",
        icon: "qris",
      },
      {
        id: "riwayat",
        label: "Riwayat Transaksi",
        title: "Riwayat Transaksi",
        path: "/riwayat",
        icon: "riwayat",
      },
      {
        id: "tutup-kasir",
        label: "Tutup Kasir",
        title: "Tutup Kasir",
        path: "/tutup-kasir",
        icon: "tutupKasir",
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
      },
      {
        id: "piutang",
        label: "Piutang",
        title: "Piutang",
        path: "/piutang",
        icon: "piutang",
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
      },
      {
        id: "harga",
        label: "Perubahan Harga",
        title: "Perubahan Harga",
        path: "/harga",
        icon: "harga",
      },
      {
        id: "satuan",
        label: "Satuan & Konversi",
        title: "Satuan & Konversi",
        path: "/satuan",
        icon: "satuan",
      },
      {
        id: "kategori",
        label: "Kategori Produk",
        title: "Kategori Produk",
        path: "/kategori",
        icon: "kategori",
      },
      {
        id: "promo",
        label: "Aturan Promo",
        title: "Aturan Promo",
        path: "/promo",
        icon: "promo",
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
        path: "/stok",
        icon: "stok",
      },
      {
        id: "stok-opname",
        label: "Stok Opname",
        title: "Stok Opname",
        path: "/stok/opname",
        icon: "stokOpname",
      },
      {
        id: "barang-masuk",
        label: "Barang Masuk",
        title: "Barang Masuk",
        path: "/stok/masuk",
        icon: "barangMasuk",
      },
      {
        id: "barang-keluar",
        label: "Barang Keluar",
        title: "Barang Keluar",
        path: "/stok/keluar",
        icon: "barangKeluar",
      },
      {
        id: "supplier",
        label: "Supplier",
        title: "Supplier",
        path: "/supplier",
        icon: "supplier",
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
      },
      {
        id: "laporan-keuangan",
        label: "Laporan Keuangan",
        title: "Laporan Keuangan",
        path: "/laporan/keuangan",
        icon: "laporanKeuangan",
      },
      {
        id: "laporan-persediaan",
        label: "Laporan Persediaan",
        title: "Laporan Persediaan",
        path: "/laporan/persediaan",
        icon: "laporanPersediaan",
      },
      {
        id: "laporan-piutang",
        label: "Laporan Piutang",
        title: "Laporan Piutang",
        path: "/laporan/piutang",
        icon: "laporanPiutang",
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
        id: "pengguna-peran",
        label: "Pengguna & Peran",
        title: "Pengguna & Peran",
        path: "/pengaturan/pengguna",
        icon: "pengguna",
      },
      {
        id: "profil-toko",
        label: "Profil Toko",
        title: "Profil Toko",
        path: "/pengaturan/toko",
        icon: "toko",
      },
      {
        id: "metode-pembayaran",
        label: "Metode Pembayaran",
        title: "Metode Pembayaran",
        path: "/pengaturan/pembayaran",
        icon: "pembayaran",
      },
      {
        id: "perangkat",
        label: "Perangkat & Printer",
        title: "Perangkat & Printer",
        path: "/pengaturan/perangkat",
        icon: "perangkat",
      },
      {
        id: "preferensi",
        label: "Preferensi Sistem",
        title: "Preferensi Sistem",
        path: "/pengaturan/preferensi",
        icon: "preferensi",
      },
      {
        id: "backup",
        label: "Backup & Restore",
        title: "Backup & Restore",
        path: "/pengaturan/backup",
        icon: "backup",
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
    return "Detail Bon Pelanggan";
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
  if (!item.access) return true;
  if (!user) return false;
  // OWNER boleh semua menu, kecuali menu yang secara eksplisit membatasi peran.
  if (user.role === "OWNER") {
    return item.access.roles?.includes(user.role) ?? true;
  }

  const roleAllowed =
    item.access.roles?.includes(user.role) ?? false;

  const permissionsAllowed =
    item.access.permissions?.every((perm) =>
      hasPermission(user, perm)
    ) ?? false;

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
