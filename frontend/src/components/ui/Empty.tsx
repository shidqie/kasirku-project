interface EmptyProps {
  title: string;
  description?: string;
}

export function Empty({ title, description }: EmptyProps) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-neutral-900">
      <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{title}</p>
      {description && (
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{description}</p>
      )}
    </div>
  );
}
