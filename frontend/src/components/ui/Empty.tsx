import { cn } from "@/lib/cn";

interface EmptyProps {
  title: string;
  description?: string;
  className?: string;
}

export function Empty({ title, description, className }: EmptyProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-dashed border-app-border bg-app-surface p-8 text-center",
        className
      )}
    >
      <p className="text-sm font-medium text-app-text">{title}</p>
      {description && (
        <p className="mt-1 text-xs text-app-muted">{description}</p>
      )}
    </div>
  );
}
