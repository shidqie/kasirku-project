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
}

/* Durasi tampil (ms). Error dibuat lebih lama agar sempat terbaca. */
const DURATION: Record<ToastItem["type"], number> = {
  success: 3000,
  info: 4000,
  error: 5500,
};

/* Batas toast yang tampil bersamaan */
const MAX_TOASTS = 3;

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({
      toasts: [...s.toasts, { id, message, type }].slice(-MAX_TOASTS),
    }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, DURATION[type]);
  },
  remove: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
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