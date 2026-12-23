import Link from "next/link";
import type { ReactNode } from "react";
import { LogInLink } from "./login-link";
import { Logo } from "./logo";
import { linkStyle, primaryButton } from "./ui";

// The top and bottom of every page on the main website.

const LINKS = [
  { href: "/#how", name: "How it works" },
  { href: "/#ai", name: "AI" },
  { href: "/#security", name: "Security" },
  { href: "/#price", name: "Price" },
];
const plainLink = "rounded font-medium text-slate-700 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Skip to the content</a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-3 sm:px-6">
          <Link href="/" className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"><Logo /></Link>
          <nav aria-label="Main" className="hidden gap-7 md:flex">
            {LINKS.map((link) => <Link key={link.href} href={link.href} className={plainLink}>{link.name}</Link>)}
          </nav>
          <div className="flex items-center gap-5">
            <LogInLink className={plainLink} />
            <span className="hidden sm:block"><Link href="/signup" className={primaryButton}>Set up your company</Link></span>
          </div>
        </div>
      </header>
      <main id="content" className="flex-1">{children}</main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-start justify-between gap-8 px-4 py-10 sm:px-6">
          <div className="max-w-sm space-y-3">
            <Logo />
            <p className="text-muted">A student project from Sri Lanka. It is free, and not a commercial service.</p>
          </div>
          <nav aria-label="Footer">
            <ul className="grid grid-cols-2 gap-x-12 gap-y-3">
              {[...LINKS, { href: "/#questions", name: "Questions" }, { href: "/#find", name: "Find a support desk" }, { href: "/privacy", name: "Privacy" }, { href: "/terms", name: "Terms" }].map((link) => (
                <li key={link.href}><Link href={link.href} className={plainLink}>{link.name}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </>
  );
}

// The privacy and terms pages: a title and short sections of text.
export function TextPage({ title, updated, intro, sections }: {
  title: string; updated: string; intro: string; sections: { title: string; text: ReactNode }[];
}) {
  return (
    <SitePage>
      <article className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="text-sm text-muted">Last changed: {updated}</p>
          <p className="text-lg text-muted">{intro}</p>
        </div>
        {sections.map((section) => (
          <section key={section.title} className="space-y-2">
            <h2 className="text-xl font-semibold">{section.title}</h2>
            <div className="space-y-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6">{section.text}</div>
          </section>
        ))}
        <p><Link href="/" className={linkStyle}>Back to the main page</Link></p>
      </article>
    </SitePage>
  );
}
