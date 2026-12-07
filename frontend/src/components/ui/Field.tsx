import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { FormError } from "./FormError";

export interface FieldProps {
  label: string;
  /** `id` elemen input yang dilabeli. */
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Elemen di kanan label, mis. tautan "Lupa password?". */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  aside,
  children,
  className,
}: FieldProps) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="block text-sm font-medium text-app-text"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {aside}
      </div>
      {children}
      {hint && !error && (
        <p id={hintId} className="text-xs text-app-muted">
          {hint}
        </p>
      )}
      {error && <FormError id={errorId}>{error}</FormError>}
    </div>
  );
}
