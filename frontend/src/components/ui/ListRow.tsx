import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface ListRowProps
  extends Omit<ComponentPropsWithRef<"div">, "children" | "title"> {
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}

export function ListRow({
  leading,
  title,
  description,
  trailing,
  className,
  ...props
}: ListRowProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b border-app-border py-3 last:border-b-0",
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 items-start gap-3">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-app-text">
            {title}
          </div>
          {description && (
            <div className="mt-1 text-xs text-app-muted">{description}</div>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
    </div>
  );
}
