import { create } from "zustand";
import { User } from "@/types";

interface AuthState {
  token: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
}

const storedUser = (() => {
  try {
    const raw = localStorage.getItem("kasirku_user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
})();

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem("kasirku_token"),
  user: storedUser,
  setAuth: (token, user) => {
    localStorage.setItem("kasirku_token", token);
    localStorage.setItem("kasirku_user", JSON.stringify(user));
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem("kasirku_token");
    localStorage.removeItem("kasirku_user");
    set({ token: null, user: null });
  },
}));
