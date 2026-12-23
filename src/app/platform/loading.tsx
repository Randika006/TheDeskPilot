// Shown for a moment while the next page is being prepared.
export default function Loading() {
  return (
    <main role="status" className="mx-auto w-full max-w-6xl flex-1 animate-pulse space-y-6 px-4 py-8 motion-reduce:animate-none sm:px-6">
      <span className="sr-only">Loading…</span>
      <div className="h-9 w-48 rounded-lg bg-slate-200" />
      <div className="h-28 rounded-xl bg-slate-200" />
      <div className="h-72 rounded-xl bg-slate-200" />
    </main>
  );
}
