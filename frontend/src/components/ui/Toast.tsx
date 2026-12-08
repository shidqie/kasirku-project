import { useToastStore } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

/* Minimalis: teks polos. Hanya error yang diberi warna agar tetap menonjol. */
const toneClasses = {
  success: "text-app-text",
  info: "text-app-muted",
  error: "text-danger",
};

export function ToastContainer() {
  const { toasts, remove } = useToastStore();

  return (
    <div
      className="fixed right-4 top-16 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-1"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => remove(t.id)}
          className={cn(
            "max-w-xs rounded-md border border-app-border bg-app-surface px-3 py-1.5 text-left text-xs leading-snug",
            toneClasses[t.type]
          )}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}