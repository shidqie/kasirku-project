import { apiFetch } from "@/lib/api-client";
import type { User } from "@/types";

export const profilApi = {
  update(payload: { nama: string; email: string }) {
    return apiFetch<User>("/users/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};
