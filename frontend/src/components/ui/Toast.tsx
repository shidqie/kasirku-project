import { useToastStore } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

const toneClasses = {
  success: "border-success/30 bg-app-surface text-success",
  error: "border-danger/30 bg-app-surface text-danger",
  info: "border-app-border bg-app-surface text-app-text",
};

export function ToastContainer() {
  const { toasts, remove } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => remove(t.id)}
          className={cn(
            "rounded-lg border px-4 py-2.5 text-left text-sm font-medium shadow-md backdrop-blur-sm",
            toneClasses[t.type]
          )}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
