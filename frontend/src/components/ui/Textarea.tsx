import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

export interface TextareaProps extends ComponentPropsWithRef<"textarea"> {
  invalid?: boolean;
}

export function Textarea({
  invalid = false,
  className,
  disabled,
  rows = 3,
  ...props
}: TextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      className={cn(
        "w-full rounded-lg border border-app-border bg-transparent px-3 py-2 text-sm text-app-text transition-colors",
        "placeholder:text-app-muted/70 focus:border-app-text focus:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-60",
        invalid && "border-danger focus:border-danger",
        className
      )}
      {...props}
    />
  );
}
