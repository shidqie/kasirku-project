import { create } from "zustand";
import { User } from "@/types";
import { authApi } from "@/features/auth/api";
import { ApiError, clearApiCache } from "@/lib/api-client";

interface AuthState {
  token: string | null;
  user: User | null;
  /** true setelah sesi selesai divalidasi ke backend (atau memang belum login). */
  hydrated: boolean;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
  hydrate: () => Promise<void>;
}

const storedUser = (() => {
  try {
    const raw = localStorage.getItem("kasirku_user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
})();

let hydratePromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem("kasirku_token"),
  user: storedUser,
  hydrated: false,

  setAuth: (token, user) => {
    localStorage.setItem("kasirku_token", token);
    localStorage.setItem("kasirku_user", JSON.stringify(user));
    set({ token, user, hydrated: true });
  },

  logout: () => {
    localStorage.removeItem("kasirku_token");
    localStorage.removeItem("kasirku_user");
    void clearApiCache();
    set({ token: null, user: null, hydrated: true });
  },

  hydrate: () => {
    if (get().hydrated) return Promise.resolve();
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      const token = get().token;
      if (!token) {
        set({ hydrated: true });
        return;
      }
      try {
        const user = await authApi.me();
        localStorage.setItem("kasirku_user", JSON.stringify(user));
        set({ token, user, hydrated: true });
      } catch (err) {
        // Hanya hapus sesi bila server eksplisit menolak token (401/403).
        // Saat offline / gangguan jaringan, pertahankan sesi lokal agar aplikasi tetap jalan.
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          localStorage.removeItem("kasirku_token");
          localStorage.removeItem("kasirku_user");
          void clearApiCache();
          set({ token: null, user: null, hydrated: true });
          return;
        }
        set({ hydrated: true });
      }
    })().finally(() => {
      hydratePromise = null;
    });

    return hydratePromise;
  },
}));
