
import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { cn } from "@/lib/cn";

interface DisabledMenuItemProps {
  icon: ReactNode;
  label: string;
  description?: string;
  className?: string;
  showBadge?: boolean;
}

export function DisabledMenuItem({
  icon,
  label,
  description = "Fitur sedang dalam tahap pengembangan.",
  className,
  showBadge = true,
}: DisabledMenuItemProps) {
  return (
    <div
      aria-disabled="true"
      title={description}
      className={cn(
        "group flex w-full cursor-not-allowed items-center gap-3",
        "rounded-lg px-3 py-2.5",
        "text-app-muted",
        "select-none",
        className
      )}
    >
      <span className="shrink-0 opacity-60">
        {icon}
      </span>

      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {label}
      </span>

      {showBadge && (
        <span
          className={cn(
            "shrink-0 rounded-md border px-2 py-0.5",
            "text-[10px] font-medium",
            "border-app-border bg-app-subtle",
            "text-app-muted"
          )}
        >
          Segera Hadir
        </span>
      )}

      <LockKeyhole
        size={14}
        className="shrink-0 opacity-50"
        aria-hidden="true"
      />
    </div>
  );
}
