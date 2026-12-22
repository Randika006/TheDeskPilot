import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "./logo";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export const primaryButton = `inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-60 ${FOCUS}`;
export const secondaryButton = `inline-flex items-center justify-center gap-2 rounded-lg border border-field bg-white px-4 py-2 font-medium hover:bg-slate-100 disabled:opacity-60 ${FOCUS}`;
export const inputStyle = `rounded-lg border border-field bg-white px-3 py-2.5 ${FOCUS}`;
export const linkStyle = `font-medium text-brand underline underline-offset-4 hover:text-brand-dark ${FOCUS}`;

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  const hintId = hint ? `${input.name}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={input.name} className="block font-medium">{label}</label>
      <input id={input.name} required aria-describedby={hintId} className={`w-full ${inputStyle}`} {...input} />
      {hint && <p id={hintId} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

// The layout used by sign-up, login and other single-form pages. Company pages
// show the company's name, and our own pages show our logo.
export function FormPage({ brand, title, intro, children }: { brand?: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <Link href="/" className={`self-start rounded-lg text-lg font-semibold ${FOCUS}`}>{brand ?? <Logo />}</Link>
      <div className="space-y-6 rounded-2xl border border-line bg-white p-6 sm:p-8">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
          {intro && <p className="text-muted">{intro}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

// The title at the top of a page in the desk, with room for a button.
export function PageHeader({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {intro && <p className="max-w-prose text-muted">{intro}</p>}
      </div>
      {children}
    </div>
  );
}

// A white box around things that belong together.
export function Panel({ title, intro, children }: { title?: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border border-line bg-white p-5 sm:p-6">
      {title && (
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {intro && <p className="max-w-prose text-muted">{intro}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

// Shown where a list has nothing in it: what belongs here, and what to do next.
export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-white px-6 py-14 text-center">
      <span aria-hidden className="rounded-full bg-brand-soft p-3 text-brand">{icon}</span>
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="max-w-prose space-y-4 text-muted">{children}</div>}
    </div>
  );
}

const TONES = {
  grey: "bg-slate-100 text-slate-700",
  blue: "bg-sky-100 text-sky-900",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  green: "bg-emerald-100 text-emerald-900",
};
export type Tone = keyof typeof TONES;

// A small label. The words carry the meaning, and the colour only helps.
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}
