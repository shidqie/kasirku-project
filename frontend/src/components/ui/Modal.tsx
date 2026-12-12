import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { cn } from "@/lib/cn";
import { IconButton } from "./IconButton";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** "floating": kartu melayang dengan handle di bawah (mobile). Default: dialog di tengah. */
  variant?: "default" | "floating";
  className?: string;
  /** Tutup saat area gelap diklik. Default true. */
  closeOnBackdrop?: boolean;
}

const sizeClasses = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "default",
  className,
  closeOnBackdrop = true,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const floating = variant === "floating";

  useEscapeKey(onClose, open);

  useEffect(() => {
    if (!open) return;

    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    focusable?.focus();

    return () => {
      previouslyFocused.current?.focus?.();
    };
  }, [open]);

  // Kunci scroll halaman di belakang modal
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={cn(
        // z-[60]: di atas bottom nav (z-50) dan backdrop FAB (z-40)
        "fixed inset-0 z-[60] flex justify-center bg-black/50 backdrop-blur-[2px]",
        floating
          ? "items-end px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          : // default: selalu di tengah, juga di mobile
            "items-center p-4"
      )}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "flex w-full flex-col overflow-hidden bg-app-surface",
          "max-h-[85dvh]",
          floating
            ? "rounded-3xl shadow-2xl"
            : "rounded-2xl border border-app-border shadow-xl",
          sizeClasses[size],
          className
        )}
      >
        {/* Handle hanya untuk variant floating */}
        {floating && (
          <div
            aria-hidden
            className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-app-border"
          />
        )}

        {/* Header */}
        <div
          className={cn(
            "flex shrink-0 items-start justify-between gap-3 px-4 sm:px-5",
            floating ? "pt-3" : "pt-4 sm:pt-5"
          )}
        >
          <div className="min-w-0">
            <h3
              id={titleId}
              className={cn(
                "break-words",
                floating
                  ? "text-sm font-medium text-app-muted"
                  : "text-base font-semibold text-app-text"
              )}
            >
              {title}
            </h3>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-app-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton
            label="Tutup"
            icon={<X className="h-5 w-5" />}
            onClick={onClose}
            size="sm"
            className="-mt-1 -mr-1 shrink-0"
          />
        </div>

        {/* Body: hanya area ini yang scroll */}
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5",
            floating ? "pb-4 pt-2" : "py-4"
          )}
        >
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-app-border px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}