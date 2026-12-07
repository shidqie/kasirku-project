import { useToastStore } from "@/hooks/useToast";

export function ToastContainer() {
  const { toasts, remove } = useToastStore();
  if (toasts.length === 0) return null;

  const badgeStyle = {
    success:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/90 dark:text-emerald-300",
    error:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/90 dark:text-red-300",
    info:
      "border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100",
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => remove(t.id)}
          className={`cursor-pointer rounded-lg border px-4 py-2.5 text-sm font-medium shadow-md backdrop-blur-sm ${badgeStyle[t.type]}`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
