import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SidebarState {
  collapsed: boolean;
  toggle: () => void;
  setCollapsed: (value: boolean) => void;
}

/**
 * Status sidebar desktop (lebar penuh vs rail ikon).
 * Disimpan di localStorage supaya pilihan pengguna tetap setelah refresh.
 * Simpan di: frontend/src/stores/sidebar.store.ts
 */
export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      collapsed: false,
      toggle: () => set((s) => ({ collapsed: !s.collapsed })),
      setCollapsed: (collapsed) => set({ collapsed }),
    }),
    { name: "kasirku.sidebar" }
  )
);