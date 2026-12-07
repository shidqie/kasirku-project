export function Skeleton({ className = "h-12 w-full" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-neutral-200/70 dark:bg-neutral-800/80 ${className}`}
    />
  );
}
