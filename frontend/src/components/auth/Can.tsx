import type { ReactNode } from "react";
import { useAuthStore } from "@/stores/auth.store";
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "@/lib/permissions";

interface CanProps {
  /** Satu izin atau beberapa izin. */
  permission: string | string[];
  /** "all" (default) mewajibkan semua izin; "any" cukup salah satu. */
  mode?: "all" | "any";
  fallback?: ReactNode;
  children: ReactNode;
}

/** Kontrol UI berbasis izin terpusat. */
export function Can({ permission, mode = "all", fallback = null, children }: CanProps) {
  const user = useAuthStore((s) => s.user);
  const allowed = Array.isArray(permission)
    ? mode === "any"
      ? hasAnyPermission(user, permission)
      : hasAllPermissions(user, permission)
    : hasPermission(user, permission);

  return <>{allowed ? children : fallback}</>;
}
