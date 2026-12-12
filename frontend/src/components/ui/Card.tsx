import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

type CardProps = ComponentPropsWithRef<"div"> & {
  // "default": kotak bergaris tipis, tanpa background, tanpa rounded, tanpa bayangan.
  // "minimal": hanya border atas & bawah, tanpa background dan tanpa rounded.
  variant?: "default" | "minimal";
};

export function Card({ className, variant = "default", ...props }: CardProps) {
  return (
    <div
      className={cn(
        variant === "minimal"
          ? "border-y border-app-border"
          : "border border-app-border",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b border-app-border px-4 py-3",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: ComponentPropsWithRef<"h3">) {
  return (
    <h3
      className={cn(
        "text-sm font-semibold tracking-tight text-app-text",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: ComponentPropsWithRef<"p">) {
  return (
    <p className={cn("mt-0.5 text-xs text-app-muted", className)} {...props} />
  );
}

export function CardAction({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div className={cn("shrink-0 text-sm", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return <div className={cn("p-4", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-2 border-t border-app-border px-4 py-3",
        className
      )}
      {...props}
    />
  );
}