import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./IconButton";

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
  /** Jumlah nomor halaman yang ditampilkan. Default 5. */
  siblings?: number;
}

function getPages(page: number, totalPages: number, siblings: number) {
  const total = siblings + 2;
  if (totalPages <= total) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const left = Math.max(2, page - Math.floor(siblings / 2));
  const right = Math.min(totalPages - 1, left + siblings - 1);
  const pages: Array<number | "ellipsis"> = [1];

  if (left > 2) pages.push("ellipsis");
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);

  return pages;
}

export function Pagination({
  page,
  totalPages,
  onChange,
  className,
  siblings = 3,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Navigasi halaman"
      className={cn("flex items-center justify-center gap-1", className)}
    >
      <IconButton
        label="Halaman sebelumnya"
        icon={<ChevronLeft className="h-4 w-4" />}
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      />
      {getPages(page, totalPages, siblings).map((item, index) =>
        item === "ellipsis" ? (
          <span
            key={`ellipsis-${index}`}
            aria-hidden="true"
            className="px-1 text-sm text-app-muted"
          >
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            aria-current={item === page ? "page" : undefined}
            onClick={() => onChange(item)}
            className={cn(
              "h-8 min-w-8 rounded-lg px-2 text-sm font-medium transition-colors",
              "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none",
              item === page
                ? "bg-app-primary text-app-primary-fg"
                : "text-app-muted hover:bg-app-subtle hover:text-app-text"
            )}
          >
            {item}
          </button>
        )
      )}
      <IconButton
        label="Halaman berikutnya"
        icon={<ChevronRight className="h-4 w-4" />}
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      />
    </nav>
  );
}
