import { CardDescription, CardTitle } from "./Card";

interface PagePlaceholderProps {
  title: string;
  fileName: string;
}

// TODO: implementasi fitur mengikuti halaman yang memakai komponen ini.
export function PagePlaceholder({ title, fileName }: PagePlaceholderProps) {
  return (
    <div className="rounded-xl border border-app-border p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">{title}</CardTitle>
          <CardDescription>Halaman ini masih dalam persiapan.</CardDescription>
        </div>
        <span className="shrink-0 rounded-md border border-app-border px-2 py-0.5 text-xs text-app-muted">
          Segera
        </span>
      </div>
      {import.meta.env.DEV && (
        <p className="font-mono-label mt-4 text-xs text-app-muted">
          File: {fileName}
        </p>
      )}
    </div>
  );
}