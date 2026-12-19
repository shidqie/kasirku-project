import { useEffect, type ReactNode } from "react";
import { useAuthStore } from "@/stores/auth.store";
import { ToastContainer } from "@/components/ui/Toast";
import { syncOnVisibilityChange, triggerSyncOnOnline } from "@/offline/sync";

const SYNC_INTERVAL_MS = 15_000;

/**
 * Menjalankan mesin sinkronisasi offline: saat aplikasi dibuka, koneksi
 * kembali, tab terlihat lagi, dan secara berkala untuk antrean `failed`
 * yang jadwal retry-nya sudah lewat.
 */
export function useSyncEngineLifecycle() {
  useEffect(() => {
    triggerSyncOnOnline();

    const handleOnline = () => triggerSyncOnOnline();
    const handleVisibility = () => syncOnVisibilityChange();

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    const timer = window.setInterval(triggerSyncOnOnline, SYNC_INTERVAL_MS);

    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(timer);
    };
  }, []);
}

export function Providers({ children }: { children: ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  useSyncEngineLifecycle();
  return (
    <>
      {children}
      <ToastContainer />
    </>
  );
}
