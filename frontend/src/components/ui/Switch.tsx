import { cn } from "@/lib/cn";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
  className,
}: SwitchProps) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      {(label || description) && (
        <span className="min-w-0">
          {label && (
            <label
              htmlFor={id}
              className={cn(
                "block text-sm font-medium text-app-text",
                disabled && "opacity-60"
              )}
            >
              {label}
            </label>
          )}
          {description && (
            <span className="mt-0.5 block text-xs text-app-muted">
              {description}
            </span>
          )}
        </span>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={!label ? "Aktifkan" : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
          "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          checked
            ? "border-app-primary bg-app-primary"
            : "border-app-border bg-app-subtle"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform dark:bg-neutral-900",
            checked ? "translate-x-6" : "translate-x-1"
          )}
        />
      </button>
    </div>
  );
}
