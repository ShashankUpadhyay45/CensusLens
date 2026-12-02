export function LoadingSkeleton({
  rows = 4,
  variant = 'cards',
}: {
  rows?: number;
  variant?: 'cards' | 'table' | 'chart';
}) {
  if (variant === 'chart') {
    return (
      <div className="cl-card animate-pulse p-5">
        <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="mt-2 h-3 w-72 rounded bg-slate-100 dark:bg-slate-800" />
        <div className="mt-6 h-64 w-full rounded-lg bg-slate-100 dark:bg-slate-800" />
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="cl-card animate-pulse overflow-hidden p-5">
        <div className="mb-4 h-5 w-44 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="h-10 w-full rounded bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="cl-card animate-pulse p-5">
          <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-7 w-36 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-3 w-40 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}
