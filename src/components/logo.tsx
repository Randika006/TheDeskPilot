// A speech bubble with a tick: a customer's message that was dealt with.
// src/app/favicon.ico shows the same drawing.
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path d="M9 7h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-5.5 4.2V22H9a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z" fill="#fff" />
      <path d="m11.5 14.6 3.2 3.2 6-6.2" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-brand" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
      <LogoMark /> DeskPilot
    </span>
  );
}
