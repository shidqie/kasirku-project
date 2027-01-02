import { apiFetch } from "@/lib/api-client";
import type { User } from "@/types";

export interface AuthResponse {
  token: string;
  user: User;
  isNew?: boolean;
}

export type DaftarRole = "kasir" | "owner";

export const authApi = {
  login(payload: { identifier: string; password: string; rememberMe?: boolean }) {
    return apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  google(payload: { idToken: string; role?: DaftarRole; rememberMe?: boolean }) {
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
    return apiFetch<{ user: Partial<User>; emailSent: boolean }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  verifyEmail(payload: { email: string; code: string }) {
    return apiFetch<{ verified: boolean; alreadyVerified: boolean }>(
      "/auth/verify-email",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  resendVerification(payload: { email: string }) {
    return apiFetch<{ sent: boolean }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  forgotPassword(payload: { email: string }) {
    return apiFetch<{ message?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resetPassword(payload: { token: string; password: string }) {
    return apiFetch<{ message?: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  me() {
    return apiFetch<User>("/auth/me");
  },
};
