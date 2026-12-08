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
  /** "floating": kartu melayang dengan handle, untuk sheet minimalis. Default tidak berubah. */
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

  if (!open) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center",
        floating
          ? // di atas bottom nav (z-50) dan backdrop FAB (z-40); memperhitungkan safe-area
            "z-[60] px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
          : "z-50 p-4"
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
          "max-h-[90vh] w-full overflow-y-auto bg-app-surface",
          floating
            ? "rounded-3xl shadow-2xl"
            : "rounded-xl border border-app-border shadow-xl",
          sizeClasses[size],
          className
        )}
      >
        {floating && (
          <div
            aria-hidden
            className="mx-auto mt-2 h-1 w-10 rounded-full bg-app-border"
          />
        )}

        <div
          className={cn(
            "flex items-start justify-between gap-3 px-5",
            floating ? "mb-0 pt-3" : "mb-4 p-5 pb-0"
          )}
        >
          <div className="min-w-0">
            <h3
              id={titleId}
              className={cn(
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

        <div className={cn("px-5", floating ? "pb-4 pt-2" : "p-5 pt-4")}>
          {children}
        </div>

        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-app-border px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}