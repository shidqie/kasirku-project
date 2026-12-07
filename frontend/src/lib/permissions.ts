import { User } from "@/types";

export function hasPermission(user: User | null, perm: string): boolean {
  if (!user) return false;
  if (user.role === "OWNER" || user.permissions.includes("*")) return true;
  return user.permissions.includes(perm);
}
