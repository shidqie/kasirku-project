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
  className,
  closeOnBackdrop = true,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] sm:items-center"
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
          "max-h-[90vh] w-full overflow-y-auto rounded-xl border border-app-border bg-app-surface shadow-xl",
          sizeClasses[size],
          className
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-3 p-5 pb-0">
          <div className="min-w-0">
            <h3
              id={titleId}
              className="text-base font-semibold text-app-text"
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
        <div className="p-5 pt-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-app-border px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
