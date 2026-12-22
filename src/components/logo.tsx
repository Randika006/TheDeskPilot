// Our logo: a speech bubble in the shape of a D, whose tail also makes it a P,
// with a pilot's pointer cut out of it. It has only one colour and the pointer
// is a real hole, so it works on every background. The same drawing is in
// src/app/icon.svg and public/brand. See public/brand/README.md
const LOGO_PATH =
  "M4 5a3 3 0 0 1 3-3h9.5a12 12 0 0 1 0 24h-4.8l-6 4.62A1.06 1.06 0 0 1 4 29.78z" + // the bubble
  "M23.3 7.1 7.9 13.2l6.7 2.7 2.7 6.7z"; // the pointer

export function LogoMark({ className = "size-7 text-brand" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path fill="currentColor" fillRule="evenodd" d={LOGO_PATH} />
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
