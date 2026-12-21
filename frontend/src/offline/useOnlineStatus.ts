import { useEffect, useState } from "react";

const HEALTH_TIMEOUT_MS = 4_000;
const HEALTH_POLL_MS = 30_000;

let currentOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
const listeners = new Set<(online: boolean) => void>();
let initialized = false;
let pollTimer: number | null = null;
let inFlightCheck: Promise<boolean> | null = null;

function setOnlineState(next: boolean) {
  if (currentOnline === next) return;
  currentOnline = next;
  listeners.forEach((cb) => cb(next));
}

/**
 * Memeriksa koneksi nyata ke API backend (bukan hanya `navigator.onLine`).
 * Jika endpoint health tidak dapat dijangkau atau timeout, dianggap offline.
 */
export async function checkApiConnectivity(): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    setOnlineState(false);
    return false;
  }
  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
      const apiBase = import.meta.env.VITE_API_URL || "/api";
      const token =
        typeof localStorage !== "undefined"
          ? localStorage.getItem("kasirku_token")
          : null;
      const endpoint = token ? `${apiBase}/sync/health` : `${apiBase}/health`;
      const res = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      // Respons 401/403 tetap menandakan server API terjangkau (bukan putus internet).
      const reachable = res.ok || res.status === 401 || res.status === 403;
      setOnlineState(reachable);
      return reachable;
    } catch {
      setOnlineState(false);
      return false;
    } finally {
      window.clearTimeout(timer);
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

function ensureInitialized() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const onOnline = () => {
    void checkApiConnectivity();
  };
  const onOffline = () => {
    setOnlineState(false);
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      void checkApiConnectivity();
    }
  };

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisibility);

  // Periksa awal secara diam-diam saat aplikasi dibuka.
  void checkApiConnectivity();
  pollTimer = window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void checkApiConnectivity();
    }
  }, HEALTH_POLL_MS);

  void pollTimer;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() => {
    ensureInitialized();
    return currentOnline;
  });

  useEffect(() => {
    ensureInitialized();
    setOnline(currentOnline);
    listeners.add(setOnline);
    return () => {
      listeners.delete(setOnline);
    };
  }, []);

  return online;
}
