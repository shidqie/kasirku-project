import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface CheckboxProps
  extends Omit<ComponentPropsWithRef<"input">, "type"> {
  label?: ReactNode;
  description?: string;
  invalid?: boolean;
}

export function Checkbox({
  label,
  description,
  invalid = false,
  className,
  id,
  disabled,
  ...props
}: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-2.5 select-none",
        disabled && "cursor-not-allowed opacity-60",
        className
      )}
    >
      <input
        id={id}
        type="checkbox"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0 rounded border-app-border accent-app-primary",
          "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none",
          invalid && "border-danger accent-danger"
        )}
        {...props}
      />
      {(label || description) && (
        <span className="min-w-0">
          {label && (
            <span className="block text-sm font-medium text-app-text">
              {label}
            </span>
          )}
          {description && (
            <span className="mt-0.5 block text-xs text-app-muted">
              {description}
            </span>
          )}
        </span>
      )}
    </label>
  );
}
