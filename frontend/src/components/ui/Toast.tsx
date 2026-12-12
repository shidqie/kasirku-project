import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToastStore } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

/* Gaya Claude: kartu bersih, sudut membulat, bayangan halus, ikon status kecil.
   Hanya ikon yang diberi warna; teks tetap netral supaya tenang dibaca. */
const tone = {
  success: { icon: CheckCircle2, iconClass: "text-success" },
  info: { icon: Info, iconClass: "text-app-muted" },
  error: { icon: AlertCircle, iconClass: "text-danger" },
} as const;

export function ToastContainer() {
  const { toasts, remove } = useToastStore();
  const ref = useRef<HTMLDivElement>(null);

  // Top layer browser (Popover API): tampil DI ATAS modal/dialog/overlay apa pun.
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void }) | null;
    if (!el) return;
    try {
      el.showPopover?.();
    } catch {
      /* sudah tampil / tidak didukung: abaikan */
    }
  }, []);

  return createPortal(
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-auto z-[2147483647] m-0 flex flex-col gap-2 overflow-visible border-0 bg-transparent p-0",
        // Mobile: merentang penuh dengan jarak aman kiri/kanan (termasuk notch/landscape).
        // w-auto menimpa width: fit-content bawaan popover, jadi left + right yang menentukan lebar.
        "left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] w-auto items-stretch",
        "top-[max(3.75rem,calc(env(safe-area-inset-top)+0.75rem))]",
        // Tablet/desktop: kartu di pojok kanan atas, lebar maksimal sm.
        "sm:left-auto sm:right-4 sm:top-[max(4rem,calc(env(safe-area-inset-top)+0.75rem))] sm:w-full sm:max-w-sm sm:items-end"
      )}
    >
      {toasts.map((t) => {
        const { icon: Icon, iconClass } = tone[t.type];
        return (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-app-border bg-app-surface px-3.5 py-3 sm:px-4",
              "shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.08)]"
            )}
          >
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconClass)} aria-hidden="true" />
            {/* min-w-0 + break-words: pesan panjang tidak mendorong kartu keluar layar */}
            <p className="min-w-0 flex-1 break-words text-sm leading-snug text-app-text">
              {t.message}
            </p>
            <button
              type="button"
              onClick={() => remove(t.id)}
              aria-label="Tutup notifikasi"
              // Area sentuh lebih besar di mobile, kembali ringkas di desktop
              className="-my-1 -mr-1.5 shrink-0 rounded-md p-1.5 text-app-muted transition-colors hover:bg-black/5 hover:text-app-text dark:hover:bg-white/10 sm:-my-0 sm:-mr-1 sm:mt-0.5 sm:p-0.5"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
}