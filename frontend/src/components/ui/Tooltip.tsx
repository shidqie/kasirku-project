import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface TooltipProps {
  content: string;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}

const sideClasses = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  bottom: "top-full left-1/2 mt-2 -translate-x-1/2",
};

export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: TooltipProps) {
  const id = useId();

  return (
    <span
      className="group relative inline-flex"
      aria-describedby={id}
    >
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          "pointer-events-none absolute z-50 rounded-md bg-app-primary px-2 py-1 text-xs font-medium whitespace-nowrap text-app-primary-fg opacity-0 shadow-md transition-opacity",
          "group-focus-within:opacity-100 group-hover:opacity-100",
          "motion-reduce:transition-none",
          sideClasses[side],
          className
        )}
      >
        {content}
      </span>
    </span>
  );
}
