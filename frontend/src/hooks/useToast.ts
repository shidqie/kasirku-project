import { useMemo } from "react";
import { create } from "zustand";

export interface ToastItem {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface ToastStore {
  toasts: ToastItem[];
  push: (message: string, type?: ToastItem["type"]) => void;
  remove: (id: string) => void;
  /** Hentikan hitung mundur toast (mis. saat disentuh/di-hover). */
  pause: (id: string) => void;
  /** Lanjutkan hitung mundur dari sisa waktunya. */
  resume: (id: string) => void;
}

/* Durasi tampil (ms). Error dibuat lebih lama agar sempat terbaca.
   Diekspor supaya Toast.tsx memakai angka yang sama untuk garis sisa waktu. */
export const DURATION: Record<ToastItem["type"], number> = {
  success: 3000,
  info: 4000,
  error: 5500,
};

/* Batas toast yang tampil bersamaan */
const MAX_TOASTS = 3;

/* Timer per toast. handle = null berarti sedang dijeda. */
interface Timer {
  handle: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
}
const timers = new Map<string, Timer>();

function hentikan(id: string) {
  const t = timers.get(id);
  if (t?.handle) clearTimeout(t.handle);
  timers.delete(id);
}

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],

  push: (message, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const next = [...get().toasts, { id, message, type }];

    // Toast yang tergeser keluar dari batas ikut dibersihkan timernya
    next.slice(0, Math.max(0, next.length - MAX_TOASTS)).forEach((t) => hentikan(t.id));
    set({ toasts: next.slice(-MAX_TOASTS) });

    const ms = DURATION[type];
    timers.set(id, {
      handle: setTimeout(() => get().remove(id), ms),
      remaining: ms,
      startedAt: Date.now(),
    });
  },

  remove: (id) => {
    hentikan(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  pause: (id) => {
    const t = timers.get(id);
    if (!t || t.handle === null) return; // belum ada / sudah dijeda
    clearTimeout(t.handle);
    t.remaining = Math.max(0, t.remaining - (Date.now() - t.startedAt));
    t.handle = null;
  },

  resume: (id) => {
    const t = timers.get(id);
    if (!t || t.handle !== null) return; // belum ada / sedang berjalan
    t.startedAt = Date.now();
    t.handle = setTimeout(() => get().remove(id), t.remaining);
  },
}));

export function useToast() {
  const push = useToastStore((s) => s.push);
  // useMemo: objek stabil, aman dipakai di dependency array useEffect/useCallback
  return useMemo(
    () => ({
      success: (msg: string) => push(msg, "success"),
      error: (msg: string) => push(msg, "error"),
      info: (msg: string) => push(msg, "info"),
    }),
    [push]
  );
}