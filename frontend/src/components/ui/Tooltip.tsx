import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface TooltipProps {
  content: string;
  children: ReactNode;
  side?: "top" | "bottom" | "right";
  /** Perataan gelembung. Pakai "end" untuk tombol di tepi kanan layar. */
  align?: "start" | "center" | "end";
  /** Sembunyikan tooltip mulai breakpoint ini (saat teks tombol sudah terlihat). */
  hideFrom?: "sm" | "md" | "lg";
  className?: string;
}

const sideClasses = {
  top: "bottom-full mb-2",
  bottom: "top-full mt-2",
  right: "left-full top-1/2 ml-2 -translate-y-1/2",
};

const alignClasses = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0",
};

const hideClasses = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
};

export function Tooltip({
  content,
  children,
  side = "top",
  align = "center",
  hideFrom,
  className,
}: TooltipProps) {
  const id = useId();

  return (
    <span className="group relative inline-flex" aria-describedby={id}>
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          "pointer-events-none absolute z-50 rounded-md bg-app-primary px-2 py-1 text-xs font-medium whitespace-nowrap text-app-primary-fg opacity-0 shadow-md transition-opacity",
          "group-focus-within:opacity-100 group-hover:opacity-100",
          "motion-reduce:transition-none",
          sideClasses[side],
          side !== "right" && alignClasses[align],
          hideFrom && hideClasses[hideFrom],
          className
        )}
      >
        {content}
      </span>
    </span>
  );
}