
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type InputSize = "sm" | "md" | "lg";
export type InputVariant = "default" | "underline";

const sizeClasses: Record<InputSize, string> = {
  sm: "h-9 text-sm",
  md: "h-10 text-sm",
  lg: "h-11 text-base",
};

export interface InputProps extends ComponentPropsWithRef<"input"> {
  invalid?: boolean;
  inputSize?: InputSize;
  variant?: InputVariant;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export function Input({
  invalid = false,
  inputSize = "md",
  variant = "default",
  leadingIcon,
  trailingIcon,
  className,
  disabled,
  ...props
}: InputProps) {
  const isUnderline = variant === "underline";

  const control = (
    <input
      aria-invalid={invalid || undefined}
      disabled={disabled}
      className={cn(
        "h-full w-full bg-transparent text-app-text",
        "transition-colors duration-200",
        "placeholder:text-app-muted/70",
        "focus:outline-none focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-60",

        // Variant
        isUnderline
          ? [
              "rounded-none border-0 border-b",
              "border-app-border",
              "focus:border-app-text",
            ]
          : [
              "rounded-lg border",
              "border-app-border",
              "focus:border-app-text",
            ],

        // Invalid
        invalid && "border-danger focus:border-danger",

        // Icon spacing
        leadingIcon ? "pl-9" : isUnderline ? "pl-0" : "pl-3",
        trailingIcon ? "pr-9" : isUnderline ? "pr-0" : "pr-3",

        className
      )}
      {...props}
    />
  );

  if (!leadingIcon && !trailingIcon) {
    return (
      <div className={cn("w-full", sizeClasses[inputSize])}>
        {control}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative w-full",
        sizeClasses[inputSize]
      )}
    >
      {leadingIcon && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-1/2",
            "left-3 flex -translate-y-1/2",
            "items-center text-app-muted",
            isUnderline && "left-0"
          )}
        >
          {leadingIcon}
        </span>
      )}

      {control}

      {trailingIcon && (
        <span
          className={cn(
            "absolute top-1/2 right-3",
            "flex -translate-y-1/2",
            "items-center text-app-muted",
            isUnderline && "right-0"
          )}
        >
          {trailingIcon}
        </span>
      )}
    </div>
  );
}
