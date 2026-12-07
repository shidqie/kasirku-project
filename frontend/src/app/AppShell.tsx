import { Outlet, useLocation } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomNav } from "@/components/layout/navigation/BottomNav";
import { resolvePageTitle } from "./menu.config";

export function AppShell() {
  const location = useLocation();
  const title = resolvePageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 transition-colors dark:bg-neutral-950 dark:text-neutral-50">
      <Sidebar />

      <div className="lg:pl-60">
        <Header title={title} />

        <main className="mx-auto max-w-5xl px-4 py-5 pb-20 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
