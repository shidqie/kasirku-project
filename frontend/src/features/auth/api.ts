import { apiFetch } from "@/lib/api-client";
import type { User } from "@/types";

export interface AuthResponse {
  token: string;
  user: User;
  isNew?: boolean;
}

export type DaftarRole = "kasir" | "owner";

export const authApi = {
  login(payload: { identifier: string; password: string }) {
    return apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  google(payload: { idToken: string; role?: DaftarRole }) {
    return apiFetch<Partial<AuthResponse>>("/auth/google", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  register(payload: {
    nama: string;
    email: string;
    password: string;
    role: DaftarRole;
  }) {
    return apiFetch<void>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  me() {
    return apiFetch<User>("/auth/me");
  },
};
