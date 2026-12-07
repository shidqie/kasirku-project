import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

/** Wrapper tabel dengan scroll horizontal agar tetap responsif. */
export function Table({
  className,
  ...props
}: ComponentPropsWithRef<"table">) {
  return (
    <div className="w-full overflow-x-auto">
      <table
        className={cn(
          "w-full border-collapse text-left text-sm text-app-text",
          className
        )}
        {...props}
      />
    </div>
  );
}

export function TableHeader({
  className,
  ...props
}: ComponentPropsWithRef<"thead">) {
  return (
    <thead
      className={cn("border-b border-app-border", className)}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: ComponentPropsWithRef<"tbody">) {
  return (
    <tbody className={cn("divide-y divide-app-border", className)} {...props} />
  );
}

export function TableRow({
  className,
  ...props
}: ComponentPropsWithRef<"tr">) {
  return (
    <tr className={cn("transition-colors hover:bg-app-subtle/60", className)} {...props} />
  );
}

export function TableHead({
  className,
  ...props
}: ComponentPropsWithRef<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "px-3 py-2 text-xs font-medium whitespace-nowrap text-app-muted",
        className
      )}
      {...props}
    />
  );
}

export function TableCell({
  className,
  ...props
}: ComponentPropsWithRef<"td">) {
  return (
    <td className={cn("px-3 py-2.5 align-middle", className)} {...props} />
  );
}

export function TableCaption({
  className,
  ...props
}: ComponentPropsWithRef<"caption">) {
  return (
    <caption className={cn("mt-2 text-xs text-app-muted", className)} {...props} />
  );
}
