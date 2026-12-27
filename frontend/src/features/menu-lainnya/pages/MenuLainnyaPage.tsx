import { Link } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import { Avatar, Badge, DisabledMenuItem, NavIcon } from "@/components/ui";
import { getVisibleMenuGroups } from "@/app/menu.config";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { usePendingVerifikasiCount } from "@/features/verifikasi";

const ROLE_LABEL = {
  OWNER: "Owner",
  ADMIN: "Admin",
  KASIR: "Kasir",
} as const;

const rowCls =
  "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-app-text outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary";

export function MenuLainnyaPage() {
  const { user, logout } = useAuthStore();
  const pendingVerifikasi = usePendingVerifikasiCount(
    hasPermission(user, PERMISSIONS.penggunaRead)
  );
  const visibleGroups = getVisibleMenuGroups(user);
  const nama = user?.nama ?? "Pengguna";
  const peran = user ? ROLE_LABEL[user.role] : "";

  return (
    <div className="mx-auto h-[calc(100dvh-var(--page-offset,10.75rem))] max-w-md space-y-6 overflow-y-auto overscroll-contain pb-24 [scrollbar-width:none] lg:h-auto lg:overflow-visible lg:pb-8 [&::-webkit-scrollbar]:hidden">
      {/* Baris profil di paling atas */}
      <Link to="/profil" className={rowCls}>
        <Avatar name={nama} size="md" className="bg-app-text text-app-bg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-app-text">
            {nama}
          </span>
          <span className="block truncate text-xs text-app-muted">
            {peran}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-app-muted" />
      </Link>

      {/* Grup menu polos tanpa border */}
      <div className="space-y-6">
        {visibleGroups.map((group) => {
          const items = group.items.filter((item) => item.id !== "profil");
          const isPengaturan = group.title.toLowerCase() === "pengaturan";
          if (items.length === 0 && !isPengaturan) return null;

          return (
            <section key={group.title}>
              <h2 className="mb-1 px-2 text-xs text-app-muted">{group.title}</h2>
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.id}>
                    {item.disabled ? (
                      <DisabledMenuItem
                        icon={
                          <NavIcon
                            name={item.icon}
                            className="h-[18px] w-[18px] shrink-0"
                          />
                        }
                        label={item.label}
                        className="px-2 py-2.5"
                      />
                    ) : (
                      <Link to={item.path} className={rowCls}>
                        <NavIcon
                          name={item.icon}
                          className="h-[18px] w-[18px] shrink-0 text-app-muted"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {item.label}
                        </span>
                        {item.id === "verifikasi-registrasi" &&
                          pendingVerifikasi > 0 && (
                            <Badge tone="danger">
                              {pendingVerifikasi > 9 ? "9+" : pendingVerifikasi}
                            </Badge>
                          )}
                        <ChevronRight className="h-4 w-4 shrink-0 text-app-muted" />
                      </Link>
                    )}
                  </li>
                ))}

                {isPengaturan && (
                  <li>
                    <button
                      type="button"
                      onClick={logout}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-danger outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary"
                    >
                      <LogOut className="h-[18px] w-[18px] shrink-0" />
                      <span className="flex-1">Keluar</span>
                    </button>
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
