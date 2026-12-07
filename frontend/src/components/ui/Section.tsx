import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface SectionProps {
  title: string;
  to?: string;
  children: ReactNode;
}

export function Section({ title, to, children }: SectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        {to && (
          <Link
            to={to}
            className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Lihat semua
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}