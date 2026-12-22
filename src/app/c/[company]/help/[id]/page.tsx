import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyFrame } from "@/components/company-frame";
import { linkStyle, primaryButton } from "@/components/ui";
import { getHelp } from "@/lib/help";

async function getArticle(params: Promise<{ id: string }>) {
  const [{ company, articles }, { id }] = await Promise.all([getHelp(), params]);
  const article = articles.find((article) => article.id === id);
  if (!article) notFound(); // it doesn't exist, or it is only for staff
  return { company, article };
}

export async function generateMetadata({ params }: PageProps<"/c/[company]/help/[id]">): Promise<Metadata> {
  return { title: (await getArticle(params)).article.title };
}

export default async function ArticlePage({ params }: PageProps<"/c/[company]/help/[id]">) {
  const { company, article } = await getArticle(params);

  return (
    <CompanyFrame name={company.name}>
      <article className="space-y-5">
        <Link href="/help" className={`inline-flex items-center gap-1.5 ${linkStyle}`}><ArrowLeft aria-hidden className="size-4" /> All help articles</Link>
        <h1 className="text-3xl font-semibold tracking-tight text-balance break-words">{article.title}</h1>
        <p className="max-w-prose text-lg whitespace-pre-wrap break-words">{article.body}</p>
      </article>
      <div className="space-y-3 rounded-xl border border-line bg-white p-6">
        <h2 className="text-lg font-semibold">Didn&apos;t this help?</h2>
        <Link href="/desk/new" className={primaryButton}>Report a problem</Link>
      </div>
    </CompanyFrame>
  );
}
