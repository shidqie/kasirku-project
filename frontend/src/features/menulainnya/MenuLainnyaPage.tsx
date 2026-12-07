import { Link } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import { NavIcon } from "@/components/ui/NavIcon";
import { useAuthStore } from "@/stores/auth.store";
import { canAccessMenuItem, MENU_GROUPS } from "@/app/menu.config";

const rowCls =
  "group flex w-full items-center gap-3.5 rounded-lg px-2 py-3 text-left text-sm text-neutral-900 outline-none transition-colors duration-150 hover:bg-neutral-100/70 focus-visible:bg-neutral-100/70 active:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-900 dark:focus-visible:bg-neutral-900 dark:active:bg-neutral-800";

const iconCls =
  "h-[18px] w-[18px] shrink-0 text-neutral-400 transition-colors duration-150 group-hover:text-neutral-900 dark:text-neutral-500 dark:group-hover:text-white";

const chevronCls =
  "h-4 w-4 shrink-0 text-neutral-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-neutral-500 dark:text-neutral-700 dark:group-hover:text-neutral-400";

const titleCls =
  "mb-1.5 px-2 text-[11px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-500";

const listCls = "divide-y divide-neutral-100 dark:divide-neutral-900";

export function MenuLainnyaPage() {
  const { logout, user } = useAuthStore();

  const groups = MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.hiddenInMenu && canAccessMenuItem(item, user)
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="mx-auto max-w-md pb-16">
      <div className="mb-8 px-2">
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-white">
          Kasirku
        </h1>
        <p className="mt-0.5 text-sm text-neutral-400 dark:text-neutral-500">
          Point of Sale System
        </p>
      </div>

      <div className="space-y-7">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className={titleCls}>{group.title}</h2>
            <ul className={listCls}>
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link to={item.path} className={rowCls}>
                    <NavIcon name={item.icon} className={iconCls} />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight className={chevronCls} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section>
          <h2 className={titleCls}>Sesi</h2>
          <ul className={listCls}>
            <li>
              <button
                type="button"
                onClick={logout}
                className="group flex w-full items-center gap-3.5 rounded-lg px-2 py-3 text-left text-sm text-red-600 outline-none transition-colors duration-150 hover:bg-red-50/70 focus-visible:bg-red-50/70 dark:text-red-400 dark:hover:bg-red-950/30 dark:focus-visible:bg-red-950/30"
              >
                <LogOut strokeWidth={1.6} className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">Keluar</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
