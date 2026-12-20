import { Outlet, useLocation } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { useSidebarStore } from "@/components/layout/Sidebar.store";
import { BottomNav } from "@/components/layout/navigation/BottomNav";
import { resolvePageTitle } from "./menu.config";

/**
 * --page-offset: tinggi yang dipakai "chrome" aplikasi di sekitar halaman. Halaman yang
 * ingin setinggi layar (mis. PelangganPage dengan scroll di dalam tabel) memakai
 *   h-[calc(100dvh-var(--page-offset))]
 * sehingga body tidak ikut scroll.
 *
 *   Mobile : header (3.5rem) + padding atas main (py-5 = 1.25rem) + pb-24 (6rem) = 10.75rem
 *   Desktop: header (3.5rem) + padding atas main (1.25rem) + lg:pb-10 (2.5rem)   = 7.25rem
 *
 * Kalau tinggi <Header /> bukan 3.5rem, sesuaikan angkanya (header + 1.25rem + padding bawah).
 * Halaman lain tidak terpengaruh: variabel ini hanya dibaca halaman yang memintanya.
 */
export function AppShell() {
  const location = useLocation();
  const collapsed = useSidebarStore((s) => s.collapsed);
  const title = resolvePageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-app-bg text-app-text transition-colors">
      <Sidebar />

      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ease-out ${
          collapsed ? "lg:pl-14" : "lg:pl-64"
        }`}
      >
        <Header title={title} />

        <main className="min-w-0 flex-1 px-4 py-4 pb-4 [--page-offset:10.75rem] sm:px-6 sm:py-6 lg:pb-6 lg:[--page-offset:7.25rem]">
          <Outlet />
        </main>

        <footer className="select-none px-4 pb-24 pt-2 text-center text-[11px] text-app-muted/60 print:hidden lg:pb-4">
          Kasirku by Alvadev
        </footer>
      </div>

      <BottomNav />
    </div>
  );
}