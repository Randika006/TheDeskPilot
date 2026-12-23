import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getPerson } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import type { HelpArticle } from "@/lib/help";
import { linkStyle, secondaryButton } from "./ui";

// The top and bottom of a company's public pages.
export async function CompanyFrame({ name, children }: { name: string; children: ReactNode }) {
  const person = await getPerson();
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="font-semibold break-words focus-visible:outline-2 focus-visible:outline-brand">{name}</Link>
          <Link href={person ? "/desk/overview" : "/login"} className={secondaryButton}>{person ? "Open my desk" : "Log in"}</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-10 px-4 py-10 sm:px-6 sm:py-16">{children}</main>
      <footer className="mx-auto w-full max-w-4xl px-4 py-8 text-sm text-muted sm:px-6">
        Support desk by <a href={siteUrl("/")} className={linkStyle}>DeskPilot</a>. <a href={siteUrl("/privacy")} className={linkStyle}>Privacy</a>
      </footer>
    </>
  );
}

export function ArticleList({ articles }: { articles: HelpArticle[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
      {articles.map((article) => (
        <li key={article.id}>
          <Link
            href={`/help/${article.id}`}
            className="flex items-center justify-between gap-4 px-5 py-4 font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <span className="min-w-0 break-words">{article.title}</span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
