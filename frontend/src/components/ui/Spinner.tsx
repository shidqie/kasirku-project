import { cn } from "@/lib/cn";

interface SpinnerProps {
  className?: string;
  /** Ukuran dalam px. Default 16. */
  size?: number;
  label?: string;
}

export function Spinner({ className, size = 16, label }: SpinnerProps) {
  return (
    <span role="status" aria-live="polite" className="inline-flex items-center">
      <svg
        className={cn("animate-spin", className)}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="3"
          className="opacity-25"
        />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label ?? "Memuat"}</span>
    </span>
  );
}
