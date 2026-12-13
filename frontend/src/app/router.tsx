import type { ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth.store";
import { AppShell } from "./AppShell";
import { canAccessMenuItem, MENU_ITEMS, MenuItem } from "./menu.config";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { DaftarPage } from "@/features/auth/pages/DaftarPage";
import { MenungguVerifikasiPage } from "@/features/auth/pages/MenungguVerifikasiPage";
import {
  VerifikasiDetailPage,
  VerifikasiRegistrasiPage,
} from "@/features/verifikasi";
import { DashboardPage } from "@/features/dashboard/pages/DashboardPage";
import { PosPage } from "@/features/transaksi/pages/PosPage";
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
import { BarangMasukPage } from "@/features/persediaan/pages/BarangMasukPage";
import { BarangKeluarPage } from "@/features/persediaan/pages/BarangKeluarPage";
import { PromoPage } from "@/features/promo/pages/PromoPage";
import { TutupKasirPage } from "@/features/transaksi/pages/TutupKasirPage";
import { SatuanKonversiPage } from "@/features/satuan/pages/SatuanKonversiPage";
import { KategoriProdukPage } from "@/features/kategori/pages/KategoriProdukPage";
import { SupplierPage } from "@/features/supplier/pages/SupplierPage";
import { UbahPasswordPage } from "@/features/keamanan/pages/UbahPasswordPage";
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
  if (!token) return <Navigate to="/login" replace />;
  return <AppShell />;
}

function MenuAccess({ item, children }: { item: MenuItem; children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (!canAccessMenuItem(item, user)) return <Navigate to="/" replace />;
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
  "/stok": <StokPage />,
  "/stok/opname": <StokOpnamePage />,
  "/stok/masuk": <BarangMasukPage />,
  "/stok/keluar": <BarangKeluarPage />,
  "/supplier": <SupplierPage />,
  "/laporan/penjualan": <LaporanPage />,
  "/laporan/keuangan": <LaporanKeuanganPage />,
  "/laporan/persediaan": <LaporanPersediaanPage />,
  "/laporan/piutang": <LaporanPiutangPage />,
  "/keamanan/password": <UbahPasswordPage />,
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

// Profil pelanggan mengikuti hak akses menu Pelanggan
const pelangganMenu = MENU_ITEMS.find((item) => item.path === "/pelanggan");
const verifikasiMenu = MENU_ITEMS.find(
  (item) => item.path === "/admin/verifikasi"
);

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/daftar", element: <DaftarPage /> },
  { path: "/daftar/menunggu", element: <MenungguVerifikasiPage /> },
  // Halaman rahasia owner: tanpa layout/menu kasir dan di luar guard login.
  { path: "/owner/piutang", element: <PiutangPageOwner /> },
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
      { path: "piutang/:pelangganId", element: <PiutangDetailPage /> },
      { path: "qris/:paymentId", element: <QrisPage /> },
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
    ],
  },
]);