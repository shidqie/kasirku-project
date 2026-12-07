import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type InputSize = "sm" | "md" | "lg";

const sizeClasses: Record<InputSize, string> = {
  sm: "h-9 text-sm",
  md: "h-10 text-sm",
  lg: "h-11 text-base",
};

export interface InputProps extends ComponentPropsWithRef<"input"> {
  invalid?: boolean;
  inputSize?: InputSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export function Input({
  invalid = false,
  inputSize = "md",
  leadingIcon,
  trailingIcon,
  className,
  disabled,
  ...props
}: InputProps) {
  const control = (
    <input
      aria-invalid={invalid || undefined}
      disabled={disabled}
      className={cn(
        "h-full w-full rounded-lg border bg-transparent text-app-text transition-colors",
        "placeholder:text-app-muted/70 focus:outline-none focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-60",
        "border-app-border focus:border-app-text",
        invalid && "border-danger focus:border-danger",
        leadingIcon ? "pl-9" : "pl-3",
        trailingIcon ? "pr-9" : "pr-3",
        className
      )}
      {...props}
    />
  );

  if (!leadingIcon && !trailingIcon) {
    return <div className={cn("w-full", sizeClasses[inputSize])}>{control}</div>;
  }

  return (
    <div className={cn("relative w-full", sizeClasses[inputSize])}>
      {leadingIcon && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2 items-center text-app-muted"
        >
          {leadingIcon}
        </span>
      )}
      {control}
      {trailingIcon && (
        <span className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center text-app-muted">
          {trailingIcon}
        </span>
      )}
    </div>
  );
}
