import { Outlet, useLocation } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomNav } from "@/components/layout/navigation/BottomNav";
import { resolvePageTitle } from "./menu.config";

export function AppShell() {
  const location = useLocation();
  const title = resolvePageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-app-bg text-app-text transition-colors">
      <Sidebar />

      <div className="lg:pl-64">
        <Header title={title} />

        <main className="mx-auto max-w-5xl px-4 py-5 pb-24 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
