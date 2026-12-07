import { NAV_ICONS, NavIconName } from "./nav-icons";

interface NavIconProps {
  name: NavIconName;
  className?: string;
}

export function NavIcon({ name, className = "w-5 h-5" }: NavIconProps) {
  const Icon = NAV_ICONS[name];
  return <Icon className={className} />;
}
