import type { ComponentProps, ReactNode } from "react";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700";

export const primaryButton = `inline-flex items-center justify-center rounded-lg bg-teal-800 px-5 py-2.5 font-medium text-white hover:bg-teal-900 disabled:opacity-60 ${FOCUS}`;
export const secondaryButton = `inline-flex items-center justify-center rounded-lg border border-slate-400 bg-white px-4 py-2 font-medium hover:bg-slate-100 disabled:opacity-60 ${FOCUS}`;
export const inputStyle = `rounded-lg border border-slate-400 bg-white px-3 py-2.5 ${FOCUS}`;
export const linkStyle = `font-medium text-teal-800 underline underline-offset-4 hover:text-teal-950 ${FOCUS}`;

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  const hintId = hint ? `${input.name}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={input.name} className="block font-medium">{label}</label>
      <input id={input.name} required aria-describedby={hintId} className={`w-full ${inputStyle}`} {...input} />
      {hint && <p id={hintId} className="text-sm text-slate-600">{hint}</p>}
    </div>
  );
}

// The layout used by sign-up, login and other single-form pages.
export function FormPage({ brand, title, intro, children }: { brand: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-12">
      <div className="space-y-2">
        <p className="font-semibold text-teal-800">{brand}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {intro && <p className="text-slate-600">{intro}</p>}
      </div>
      {children}
    </main>
  );
}
