import type { ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth.store";
import { AksesDitolakPage } from "@/features/auth/pages/AksesDitolakPage";
import { AppShell } from "./AppShell";
import { canAccessMenuItem, MENU_ITEMS, MenuItem } from "./menu.config";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { DaftarPage } from "@/features/auth/pages/DaftarPage";
import { MenungguVerifikasiPage } from "@/features/auth/pages/MenungguVerifikasiPage";
import { VerifikasiEmailPage } from "@/features/auth/pages/VerifikasiEmailPage";
import { LupaPasswordPage } from "@/features/auth/pages/LupaPasswordPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import {
  VerifikasiDetailPage,
  VerifikasiRegistrasiPage,
} from "@/features/verifikasi";
import { DashboardPage } from "@/features/dashboard/pages/DashboardPage";
import { PosPage } from "@/features/transaksi/pages/PosPage";
import { RemoteScannerPage } from "@/features/transaksi/pages/RemoteScannerPage";
import { PiutangPage } from "@/features/piutang/pages/PiutangPage";
import { PiutangDetailPage } from "@/features/piutang/pages/PiutangDetailPage";
import { PiutangPageOwner } from "@/features/piutang/pages/PiutangPageOwner";
import { MenuLainnyaPage } from "@/features/menu-lainnya/pages/MenuLainnyaPage";
import { ProdukPage } from "@/features/produk/pages/ProdukPage";
import { PelangganPage } from "@/features/pelanggan/pages/PelangganPage";
import { PelangganProfile } from "@/features/pelanggan/pages/PelangganProfile";
import { RiwayatPage } from "@/features/transaksi/pages/RiwayatPage";
import { LaporanPage } from "@/features/laporan/pages/LaporanPage";
import { LaporanKeuanganPage } from "@/features/laporan/pages/LaporanKeuanganPage";
import { LaporanPersediaanPage } from "@/features/laporan/pages/LaporanPersediaanPage";
import { LaporanPiutangPage } from "@/features/laporan/pages/LaporanPiutangPage";
import { QrisPage } from "@/features/qris/pages/QrisPage";
import { VerifikasiPembayaranPage } from "@/features/qris/pages/VerifikasiPembayaranPage";
import { HargaPage } from "@/features/harga/pages/HargaPage";
import { StokPage } from "@/features/stok/pages/StokPage";
import { StokOpnamePage } from "@/features/stok/pages/StokOpnamePage";
import { BarangMasukKeluarPage } from "@/features/persediaan/pages/BarangMasukKeluarPage";
import { PromoPage } from "@/features/promo/pages/PromoPage";
import { TutupKasirPage } from "@/features/transaksi/pages/TutupKasirPage";
import { SatuanKonversiPage } from "@/features/satuan/pages/SatuanKonversiPage";
import { KategoriProdukPage } from "@/features/kategori/pages/KategoriProdukPage";
import { SupplierPage } from "@/features/supplier/pages/SupplierPage";
import { UbahPasswordPage } from "@/features/keamanan/pages/UbahPasswordPage";
import { LupaPasswordKeamananPage } from "@/features/keamanan/pages/LupaPasswordKeamananPage";
import { AturPinPage } from "@/features/keamanan/pages/AturPinPage";
import { RiwayatLoginPage } from "@/features/keamanan/pages/RiwayatLoginPage";
import { PenggunaPeranPage } from "@/features/pengguna/pages/PenggunaPeranPage";
import { ProfilTokoPage } from "@/features/toko/pages/ProfilTokoPage";
import { MetodePembayaranPage } from "@/features/pembayaran/pages/MetodePembayaranPage";
import { PerangkatPrinterPage } from "@/features/perangkat/pages/PerangkatPrinterPage";
import { PreferensiSistemPage } from "@/features/preferensi/pages/PreferensiSistemPage";
import { BackupRestorePage } from "@/features/backup/pages/BackupRestorePage";
import { ProfilSayaPage } from "@/features/profil/pages/ProfilSayaPage";

function ProtectedRoute() {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-app-bg text-sm text-app-muted">
        Memeriksa sesi...
      </div>
    );
  }
  if (!token || !user) return <Navigate to="/login" replace />;
  return <AppShell />;
}

function MenuAccess({ item, children }: { item: MenuItem; children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccessMenuItem(item, user)) return <AksesDitolakPage />;
  return children;
}

const ROUTE_ELEMENTS: Record<string, ReactNode> = {
  "/": <DashboardPage />,
  "/kasir": <PosPage />,
  "/qris": <QrisPage />,
  "/verifikasi-pembayaran": <VerifikasiPembayaranPage />,
  "/riwayat": <RiwayatPage />,
  "/tutup-kasir": <TutupKasirPage />,
  "/pelanggan": <PelangganPage />,
  "/piutang": <PiutangPage />,
  "/produk": <ProdukPage />,
  "/harga": <HargaPage />,
  "/satuan": <SatuanKonversiPage />,
  "/kategori": <KategoriProdukPage />,
  "/promo": <PromoPage />,
  "/persediaan/stok": <StokPage />,
  "/persediaan/stok-opname": <StokOpnamePage />,
  "/persediaan/barang-masuk-keluar": <BarangMasukKeluarPage />,
  "/persediaan/supplier": <SupplierPage />,
  "/laporan/penjualan": <LaporanPage />,
  "/laporan/keuangan": <LaporanKeuanganPage />,
  "/laporan/persediaan": <LaporanPersediaanPage />,
  "/laporan/piutang": <LaporanPiutangPage />,
  "/keamanan/password": <UbahPasswordPage />,
  "/keamanan/lupa-password": <LupaPasswordKeamananPage />,
  "/keamanan/pin": <AturPinPage />,
  "/keamanan/riwayat": <RiwayatLoginPage />,
  "/pengaturan/pengguna": <PenggunaPeranPage />,
  "/pengaturan/toko": <ProfilTokoPage />,
  "/pengaturan/pembayaran": <MetodePembayaranPage />,
  "/pengaturan/perangkat": <PerangkatPrinterPage />,
  "/pengaturan/preferensi": <PreferensiSistemPage />,
  "/pengaturan/backup": <BackupRestorePage />,
  "/profil": <ProfilSayaPage />,
  "/menu-lainnya": <MenuLainnyaPage />,
  "/admin/verifikasi": <VerifikasiRegistrasiPage />,
};

const menuRoutes = MENU_ITEMS.map((item) => {
  const element = <MenuAccess item={item}>{ROUTE_ELEMENTS[item.path]}</MenuAccess>;

  return item.path === "/"
    ? { index: true, element }
    : { path: item.path.replace(/^\//, ""), element };
});

// Rute dinamis mengikuti hak akses menu induknya.
const pelangganMenu = MENU_ITEMS.find((item) => item.path === "/pelanggan");
const piutangMenu = MENU_ITEMS.find((item) => item.path === "/piutang");
const qrisMenu = MENU_ITEMS.find((item) => item.path === "/qris");
const verifikasiMenu = MENU_ITEMS.find(
  (item) => item.path === "/admin/verifikasi"
);

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/daftar", element: <DaftarPage /> },
  { path: "/daftar/verifikasi-email", element: <VerifikasiEmailPage /> },
  { path: "/daftar/menunggu", element: <MenungguVerifikasiPage /> },
  { path: "/lupa-password", element: <LupaPasswordPage /> },
  { path: "/reset-password", element: <ResetPasswordPage /> },
  // Halaman rahasia owner: tanpa layout/menu kasir dan di luar guard login.
  { path: "/owner/piutang", element: <PiutangPageOwner /> },
  // Halaman kamera scanner nirkabel HP (tanpa login, validasi via kode sesi QR).
  { path: "/scanner", element: <RemoteScannerPage /> },
  {
    path: "/",
    element: <ProtectedRoute />,
    children: [
      ...menuRoutes,
      {
        path: "pelanggan/:id",
        element: pelangganMenu ? (
          <MenuAccess item={pelangganMenu}>
            <PelangganProfile />
          </MenuAccess>
        ) : (
          <Navigate to="/" replace />
        ),
      },
      {
        path: "piutang/:pelangganId",
        element: piutangMenu ? (
          <MenuAccess item={piutangMenu}>
            <PiutangDetailPage />
          </MenuAccess>
        ) : (
          <Navigate to="/" replace />
        ),
      },
      {
        path: "qris/:paymentId",
        element: qrisMenu ? (
          <MenuAccess item={qrisMenu}>
            <QrisPage />
          </MenuAccess>
        ) : (
          <Navigate to="/" replace />
        ),
      },
      {
        path: "admin/verifikasi/:id",
        element: verifikasiMenu ? (
          <MenuAccess item={verifikasiMenu}>
            <VerifikasiDetailPage />
          </MenuAccess>
        ) : (
          <Navigate to="/" replace />
        ),
      },

      // Alias lama agar tautan/bookmark yang sudah ada tetap berjalan.
      { path: "pos", element: <Navigate to="/kasir" replace /> },
      { path: "laporan", element: <Navigate to="/laporan/penjualan" replace /> },
      { path: "quick-qris", element: <Navigate to="/qris" replace /> },
      { path: "cek-harga", element: <Navigate to="/harga" replace /> },
      { path: "piutang/tambah", element: <Navigate to="/piutang" replace /> },
      { path: "pengaturan", element: <Navigate to="/pengaturan/toko" replace /> },
      { path: "lainnya", element: <Navigate to="/menu-lainnya" replace /> },
      { path: "stok", element: <Navigate to="/persediaan/stok" replace /> },
      { path: "stok/opname", element: <Navigate to="/persediaan/stok-opname" replace /> },
      { path: "stok/masuk", element: <Navigate to="/persediaan/barang-masuk-keluar?tab=masuk" replace /> },
      { path: "stok/keluar", element: <Navigate to="/persediaan/barang-masuk-keluar?tab=keluar" replace /> },
      { path: "supplier", element: <Navigate to="/persediaan/supplier" replace /> },
      { path: "barang-masuk", element: <Navigate to="/persediaan/barang-masuk-keluar?tab=masuk" replace /> },
      { path: "barang-keluar", element: <Navigate to="/persediaan/barang-masuk-keluar?tab=keluar" replace /> },
    ],
  },
]);