import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface StatProps {
  label: string;
  value: ReactNode;
  hint?: string;
  className?: string;
}

export function Stat({ label, value, hint, className }: StatProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-xs text-app-muted">{label}</p>
      <p className="mt-1 text-base font-semibold tabular-nums text-app-text">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-app-muted">{hint}</p>}
    </div>
  );
}
