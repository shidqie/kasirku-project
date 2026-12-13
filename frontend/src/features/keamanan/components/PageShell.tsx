import type { ReactNode } from "react";

type PageShellProps = {
  title: string;
  description?: string;
  /** "sm" untuk form, "lg" untuk daftar/tabel */
  width?: "sm" | "lg";
  /** Teks tengah untuk form, kiri untuk daftar */
  align?: "center" | "left";
  children: ReactNode;
};

const WIDTH = {
  sm: "max-w-sm",
  lg: "max-w-2xl",
} as const;

/** Pembungkus halaman minimalis: tanpa kartu, tanpa border, mengikuti gaya halaman login. */
export function PageShell({
  title,
  description,
  width = "sm",
  align = "center",
  children,
}: PageShellProps) {
  return (
    <div className="w-full bg-app-bg px-4 py-8 text-app-text sm:px-6 sm:py-12">
      <div className={`mx-auto w-full ${WIDTH[width]} motion-safe:animate-fade-up`}>
        <header
          className={`mb-8 space-y-1.5 ${align === "center" ? "text-center" : "text-left"}`}
        >
          <h1 className="text-2xl font-bold tracking-tight text-app-text">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-app-muted">{description}</p>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}