import { apiFetch } from "@/lib/api-client";

export type UserRole = "OWNER" | "ADMIN" | "KASIR";

export interface PenggunaRow {
  id: string;
  nama: string;
  email: string;
  role: UserRole;
  aktif: boolean;
  createdAt?: string;
}

export interface PenggunaPayload {
  nama: string;
  email: string;
  password?: string;
  role: UserRole;
  aktif?: boolean;
}

export const penggunaApi = {
  list() {
    return apiFetch<PenggunaRow[]>("/users");
  },

  peran() {
    return apiFetch<Record<UserRole, string[]>>("/users/peran");
  },

  create(payload: PenggunaPayload) {
    return apiFetch<PenggunaRow>("/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(id: string, payload: PenggunaPayload) {
    return apiFetch<PenggunaRow>(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  remove(id: string) {
    return apiFetch<void>(`/users/${id}`, { method: "DELETE" });
  },
};
