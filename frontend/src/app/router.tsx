import type { ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth.store";
import { AppShell } from "./AppShell";
import { canAccessMenuItem, MENU_ITEMS, MenuItem } from "./menu.config";
import { LoginPage } from "@/features/auth/LoginPage";
import { DashboardPage } from "@/features/dashboard/pages/DashboardPage";
import { PosPage } from "@/features/pos/PosPage";
import { PiutangPage } from "@/features/piutang/pages/PiutangPage";
import { PiutangDetailPage } from "@/features/piutang/pages/PiutangDetailPage";
import { MenuLainnyaPage } from "@/features/menulainnya/MenuLainnyaPage";
import { ProdukPage } from "@/features/produk/ProdukPage";
import { PelangganPage } from "@/features/pelanggan/PelangganPage";
import { RiwayatPage } from "@/features/riwayat/RiwayatPage";
import { LaporanPage } from "@/features/laporan/LaporanPage";
import { LaporanKeuanganPage } from "@/features/laporan/LaporanKeuanganPage";
import { LaporanPersediaanPage } from "@/features/laporan/LaporanPersediaanPage";
import { LaporanPiutangPage } from "@/features/laporan/LaporanPiutangPage";
import { QrisPage } from "@/features/qris/QrisPage";
import { VerifikasiPembayaranPage } from "@/features/qris/VerifikasiPembayaranPage";
import { HargaPage } from "@/features/harga/HargaPage";
import { StokPage } from "@/features/stok/StokPage";
import { StokOpnamePage } from "@/features/stok/StokOpnamePage";
import { BarangMasukPage } from "@/features/stok/BarangMasukPage";
import { BarangKeluarPage } from "@/features/stok/BarangKeluarPage";
import { PromoPage } from "@/features/promo/PromoPage";
import { TutupKasirPage } from "@/features/transaksi/TutupKasirPage";
import { PelangganTeratasPage } from "@/features/pelanggan/PelangganTeratasPage";
import { SatuanKonversiPage } from "@/features/produk/SatuanKonversiPage";
import { KategoriProdukPage } from "@/features/produk/KategoriProdukPage";
import { SupplierPage } from "@/features/supplier/SupplierPage";
import { UbahPasswordPage } from "@/features/keamanan/UbahPasswordPage";
import { AturPinPage } from "@/features/keamanan/AturPinPage";
import { RiwayatLoginPage } from "@/features/keamanan/RiwayatLoginPage";
import { PenggunaPeranPage } from "@/features/pengaturan/PenggunaPeranPage";
import { ProfilTokoPage } from "@/features/pengaturan/ProfilTokoPage";
import { MetodePembayaranPage } from "@/features/pengaturan/MetodePembayaranPage";
import { PerangkatPrinterPage } from "@/features/pengaturan/PerangkatPrinterPage";
import { PreferensiSistemPage } from "@/features/pengaturan/PreferensiSistemPage";
import { BackupRestorePage } from "@/features/pengaturan/BackupRestorePage";
import { ProfilSayaPage } from "@/features/profil/ProfilSayaPage";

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
  "/pelanggan/teratas": <PelangganTeratasPage />,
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
};

const menuRoutes = MENU_ITEMS.map((item) => {
  const element = <MenuAccess item={item}>{ROUTE_ELEMENTS[item.path]}</MenuAccess>;

  return item.path === "/"
    ? { index: true, element }
    : { path: item.path.replace(/^\//, ""), element };
});

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: <ProtectedRoute />,
    children: [
      ...menuRoutes,
      { path: "piutang/:pelangganId", element: <PiutangDetailPage /> },
      { path: "qris/:paymentId", element: <QrisPage /> },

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
