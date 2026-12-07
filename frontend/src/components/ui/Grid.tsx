import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

interface GridProps extends ComponentPropsWithRef<"div"> {
  /** Jumlah kolom pada layar besar. Default 2. */
  cols?: 1 | 2 | 3 | 4;
  gap?: "none" | "sm" | "md" | "lg";
}

const gapClasses = {
  none: "gap-0",
  sm: "gap-3",
  md: "gap-4",
  lg: "gap-6",
};

const colsClasses = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
};

export function Grid({
  cols = 2,
  gap = "md",
  className,
  ...props
}: GridProps) {
  return (
    <div
      className={cn("grid", colsClasses[cols], gapClasses[gap], className)}
      {...props}
    />
  );
}
