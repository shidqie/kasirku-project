import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends ComponentPropsWithRef<"select"> {
  options: SelectOption[];
  invalid?: boolean;
}

export function Select({
  options,
  invalid = false,
  className,
  ...props
}: SelectProps) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={cn(
        "h-10 w-full rounded-lg border border-app-border bg-transparent px-3 text-sm text-app-text transition-colors",
        "focus:border-app-text focus:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-60",
        invalid && "border-danger focus:border-danger",
        className
      )}
      {...props}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
