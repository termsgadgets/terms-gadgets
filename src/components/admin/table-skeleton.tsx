/** Loading placeholder for admin tables. */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="mt-6 animate-pulse" aria-hidden>
      <div className="mb-4 flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-8 w-24 rounded-full bg-stone-100" />
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-200">
        <div className="h-11 bg-stone-50" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-t border-stone-100 px-4 py-3">
            <div className="size-10 rounded-lg bg-stone-100" />
            <div className="h-3 flex-1 rounded bg-stone-100" />
            <div className="h-3 w-20 rounded bg-stone-100" />
            <div className="h-3 w-16 rounded bg-stone-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
