import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ButtonSize, ButtonVariant } from "./Button";

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-app-primary text-app-primary-fg hover:opacity-90",
  secondary: "bg-app-subtle text-app-text hover:bg-app-subtle/70",
  outline:
    "border border-app-border bg-transparent text-app-text hover:bg-app-subtle",
  ghost: "bg-transparent text-app-text hover:bg-app-subtle",
  danger: "bg-danger text-white hover:bg-danger/90",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-11 w-11",
};

export interface IconButtonProps
  extends Omit<ComponentPropsWithRef<"button">, "children"> {
  /** Nama aksesibel tombol (wajib untuk ikon saja). */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function IconButton({
  label,
  icon,
  variant = "ghost",
  size = "md",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center rounded-lg transition-colors select-none",
        "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-50",
        variantClasses[variant],
        sizeClasses[size],
        "touch-manipulation",
        className
      )}
      {...props}
    >
      <span aria-hidden="true" className="flex items-center justify-center">
        {icon}
      </span>
    </button>
  );
}
