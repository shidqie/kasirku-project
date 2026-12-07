import { ReactNode, useEffect } from "react";
import { RealtimeProvider } from "@neon/realtime-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { syncOfflineQueue } from "@/offline/sync";
import { realtimeClient } from "@/lib/realtime";
import { useAuthStore } from "@/stores/auth.store";
import { ToastContainer } from "@/components/ui/Toast";
import { User } from "@/types";

export function AppProviders({ children }: { children: ReactNode }) {
  const online = useOnlineStatus();
  const { token, setAuth, logout } = useAuthStore();

  useEffect(() => {
    if (!token) return;
    apiFetch<User>("/auth/me")
      .then((user) => setAuth(token, user))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          logout();
        }
      });
  }, [token, setAuth, logout]);

  useEffect(() => {
    if (online && token) {
      syncOfflineQueue().catch(() => {});
    }
  }, [online, token]);

  const content = (
    <>
      {children}
      <ToastContainer />
    </>
  );

  if (realtimeClient) {
    return <RealtimeProvider client={realtimeClient}>{content}</RealtimeProvider>;
  }

  return content;
}
