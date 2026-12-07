import { NavLink } from "react-router-dom";
import { NavIcon } from "@/components/ui/NavIcon";
import { MenuItem } from "@/app/menu.config";

export function BottomNavItem({ item, label }: { item: MenuItem; label: string }) {
  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      className={({ isActive }) =>
        `flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 pt-3 pb-1.5 text-[11px] transition-colors duration-200 [-webkit-tap-highlight-color:transparent] active:scale-95 min-[400px]:text-xs ${
          isActive
            ? "font-semibold text-neutral-900 dark:text-white"
            : "font-medium text-neutral-400 dark:text-neutral-500 [@media(hover:hover)]:hover:text-neutral-900 dark:[@media(hover:hover)]:hover:text-white"
        }`
      }
    >
      <NavIcon name={item.icon} className="h-6 w-6" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </NavLink>
  );
}
