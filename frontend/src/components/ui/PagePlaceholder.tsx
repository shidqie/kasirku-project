interface PagePlaceholderProps {
  title: string;
  fileName: string;
}

// TODO: implementasi fitur mengikuti halaman yang memakai komponen ini.
export function PagePlaceholder({ title, fileName }: PagePlaceholderProps) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
      <h2 className="text-lg font-semibold tracking-tight text-neutral-900 dark:text-white">
        {title}
      </h2>
      <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
        Halaman ini masih dalam persiapan.
      </p>
      {import.meta.env.DEV && (
        <p className="mt-4 font-mono-label text-xs text-neutral-400 dark:text-neutral-500">
          File: {fileName}
        </p>
      )}
    </section>
  );
}
