import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface Props {
  judul: string;
  to?: string;
  children: ReactNode;
}

export function Section({ judul, to, children }: Props) {
  return (
    <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">{judul}</h2>
        {to && (
          <Link to={to} className="text-sm text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
            Lihat semua
          </Link>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}