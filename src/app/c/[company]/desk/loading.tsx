// Shown for a moment while the next page is being prepared.
export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-6 motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="h-9 w-48 rounded-lg bg-slate-200" />
      <div className="h-10 w-full max-w-md rounded-lg bg-slate-200" />
      <div className="h-72 rounded-xl bg-slate-200" />
    </div>
  );
}
