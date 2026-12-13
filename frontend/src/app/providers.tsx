import { useEffect, type ReactNode } from "react";
import { ToastContainer } from "@/components/ui/Toast";
import { triggerSyncOnOnline } from "@/offline/sync";

/**
 * Hook that runs when online status changes and triggers sync.
 */
export function useOnlineStatusEffect() {
  useEffect(() => {
    triggerSyncOnOnline();

    const handleOnline = () => {
      triggerSyncOnOnline();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, []);
}

export function Providers({ children }: { children: ReactNode }) {
  useOnlineStatusEffect();
  return (
    <>
      {children}
      <ToastContainer />
    </>
  );
}
