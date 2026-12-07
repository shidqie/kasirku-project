import { NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { NavIcon } from "@/components/ui/NavIcon";
import { useAuthStore } from "@/stores/auth.store";
import { canAccessMenuItem, MENU_GROUPS } from "@/app/menu.config";

export function Sidebar() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-neutral-200 bg-white lg:flex dark:border-neutral-800 dark:bg-neutral-950">
      <div className="flex h-14 items-center gap-2.5 border-b border-neutral-100 px-5 dark:border-neutral-900">
        <Logo className="h-8 w-8" />
        <div>
          <p className="text-sm font-semibold tracking-tight text-neutral-900 dark:text-white">
            Kasirku
          </p>
          <p className="text-[11px] text-neutral-400 dark:text-neutral-500">Point of Sale</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-5">
          {MENU_GROUPS.map((group) => {
            const items = group.items.filter(
              (item) => !item.hiddenInMenu && canAccessMenuItem(item, user)
            );
            if (items.length === 0) return null;

            return (
              <section key={group.title}>
                <h2 className="mb-1 px-2 text-[10px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                  {group.title}
                </h2>
                <ul className="space-y-0.5">
                  {items.map((item) => (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === "/"}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors ${
                            isActive
                              ? "bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-white"
                              : "font-medium text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white"
                          }`
                        }
                      >
                        <NavIcon name={item.icon} className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-neutral-100 px-3 py-3 dark:border-neutral-900">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-50/70 dark:text-red-400 dark:hover:bg-red-950/30"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Keluar</span>
        </button>
      </div>
    </aside>
  );
}
