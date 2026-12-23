import { Search } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "./logo";

// Buttons that are busy use aria-disabled, not disabled: a disabled button
// loses the keyboard focus, and the person has to find their place again.
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export const primaryButton = `inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60 ${FOCUS}`;
export const secondaryButton = `inline-flex items-center justify-center gap-2 rounded-lg border border-field bg-white px-4 py-2 font-medium hover:bg-slate-100 disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60 ${FOCUS}`;
export const inputStyle = `rounded-lg border border-field bg-white px-3 py-2.5 ${FOCUS}`;
// For actions that are hard to undo, such as pausing a company.
export const dangerButton = `inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-5 py-2.5 font-medium text-white hover:bg-red-800 disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60 ${FOCUS}`;
// Tabs such as the inbox lists and the report periods. The current one is filled.
export const pillLink = `rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-200 aria-[current=page]:bg-brand aria-[current=page]:text-white ${FOCUS}`;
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
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{title}</h1>
          {intro && <p className="break-words text-muted">{intro}</p>}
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
        <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{title}</h1>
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

// One number. With href, the whole box is a link to the list behind it. When
// isBad, it also says so in words, because colour alone is not enough.
export function Figure({ name, value, note, href, isBad }: { name: string; value: string | number; note?: string; href?: string; isBad?: boolean }) {
  const valueId = `figure-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className={`relative rounded-xl border bg-white p-4 sm:p-5 ${isBad ? "border-red-700" : "border-line"} ${href ? "hover:bg-slate-50" : ""}`}>
      <dt className="text-muted">
        {href ? (
          // The link reads out the number too, not only the name.
          <Link href={href} aria-describedby={valueId} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">{name}</Link>
        ) : name}
      </dt>
      <dd id={valueId} className={`text-2xl font-semibold tracking-tight sm:text-3xl ${isBad ? "text-red-700" : ""}`}>{value}</dd>
      {isBad && <dd className="text-sm font-semibold text-red-700">Needs attention</dd>}
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}

// label names the table for screen readers, and empty says why it has no rows.
export function Table({ heads, rows, label, empty = "Nothing to show." }: {
  heads: string[]; rows: ReactNode[][]; label?: string; empty?: string;
}) {
  if (rows.length === 0) return <p className="text-muted">{empty}</p>;

  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label ?? `${heads[0]} table`}>
      <table className="w-full text-left">
        <thead className="border-b border-field">
          <tr>{heads.map((head) => <th key={head} className="py-2 pr-6 font-semibold">{head}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, column) => <td key={column} className="py-3 pr-6 tabular-nums">{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const PAGE_SIZE = 50;

// The words are shown in the web address, so that the back button works.
export function SearchForm({ action, search, label, isRequired }: { action: string; search: string; label: string; isRequired?: boolean }) {
  return (
    <form action={action} role="search" className="flex w-full gap-2 sm:w-auto">
      <input
        type="search" name="search" key={search} defaultValue={search} maxLength={150} required={isRequired}
        aria-label={`Search by ${label.toLowerCase()}`} placeholder={label} className={`min-w-0 flex-1 sm:w-64 ${inputStyle}`}
      />
      <button className={secondaryButton}><Search aria-hidden className="size-4" /> Search</button>
    </form>
  );
}

export function Pages({ page, hasMore, link }: { page: number; hasMore: boolean; link: (page: number) => string }) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pages" className="flex items-center gap-4">
      {page > 1 && <Link href={link(page - 1)} className={secondaryButton}>Previous</Link>}
      <span className="text-muted">Page {page}</span>
      {hasMore && <Link href={link(page + 1)} className={secondaryButton}>Next</Link>}
    </nav>
  );
}
