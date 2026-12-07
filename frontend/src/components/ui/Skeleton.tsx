import { cn } from "@/lib/cn";

export function Skeleton({ className = "h-12 w-full" }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-app-subtle motion-reduce:animate-none",
        className
      )}
      aria-hidden="true"
    />
  );
}
