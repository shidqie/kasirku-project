import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

interface SectionProps {
  title: string;
  description?: string;
  /** Tautan "Lihat semua" di kanan judul. */
  to?: string;
  linkLabel?: string;
  /** Aksi kustom di kanan judul (menimpa `to`). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  titleClassName?: string;
  contentClassName?: string;
}

export function Section({
  title,
  description,
  to,
  linkLabel = "Lihat semua",
  action,
  children,
  className,
  titleClassName,
  contentClassName,
}: SectionProps) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={cn(
              "text-base font-semibold text-app-text",
              titleClassName
            )}
          >
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-xs text-app-muted">{description}</p>
          )}
        </div>
        {action ??
          (to && (
            <Link
              to={to}
              className="shrink-0 text-sm font-medium text-app-text underline-offset-4 hover:underline"
            >
              {linkLabel}
            </Link>
          ))}
      </div>
      <div className={contentClassName}>{children}</div>
    </section>
  );
}
