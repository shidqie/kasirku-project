import { NavLink } from "react-router-dom";
import { NavIcon } from "@/components/ui/NavIcon";
import { MenuItem } from "@/app/menu.config";

export function BottomNavItem({
  item,
  label,
}: {
  item: MenuItem;
  label?: string;
}) {
  const displayLabel = label ?? item.label;
  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      className={({ isActive }) =>
        `flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 pt-3 pb-1.5 text-[11px] outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] active:scale-95 focus-visible:ring-2 focus-visible:ring-app-primary min-[400px]:text-xs ${
          isActive
            ? "font-semibold text-app-text"
            : "font-medium text-app-muted [@media(hover:hover)]:hover:text-app-text"
        }`
      }
    >
      <NavIcon name={item.icon} className="h-6 w-6" />
      <span className="max-w-full px-0.5 text-center leading-tight">{displayLabel}</span>
    </NavLink>
  );
}
