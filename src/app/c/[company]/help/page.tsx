import { BookOpen, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleList, CompanyFrame } from "@/components/company-frame";
import { EmptyState, inputStyle, primaryButton, secondaryButton } from "@/components/ui";
import { getHelp, searchHelp } from "@/lib/help";

export const metadata: Metadata = { title: "Help" };

// The help centre: every article that the admin shows to customers.
export default async function HelpPage({ searchParams }: PageProps<"/c/[company]/help">) {
  const { company, articles } = await getHelp();
  const asked = (await searchParams).search;
  const search = typeof asked === "string" ? asked.trim().slice(0, 100) : "";
  const found = searchHelp(articles, search);

  return (
    <CompanyFrame name={company.name}>
      <div className="space-y-5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Help articles</h1>
        <form action="/help" role="search" className="flex max-w-xl gap-2">
          <input
            type="search" name="search" defaultValue={search} maxLength={100}
            aria-label="Search the help articles" placeholder="For example: router" className={`min-w-0 flex-1 ${inputStyle}`}
          />
          <button className={secondaryButton}><Search aria-hidden className="size-4" /> Search</button>
        </form>
      </div>
      {found.length > 0 ? <ArticleList articles={found} /> : (
        <EmptyState icon={<BookOpen />} title={search ? "No article has these words" : "There are no articles yet"}>
          <p>{search ? "Try fewer or other words, or ask us directly." : "Ask us directly, and we will help you."}</p>
          <Link href="/desk/new" className={primaryButton}>Report a problem</Link>
        </EmptyState>
      )}
    </CompanyFrame>
  );
}
