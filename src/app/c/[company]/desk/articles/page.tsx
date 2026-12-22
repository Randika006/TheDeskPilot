import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { inputStyle, secondaryButton } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { deleteArticle, saveArticle } from "./actions";

export const metadata: Metadata = { title: "Articles" };

type Article = { id: string; title: string; body: string };

export default async function ArticlesPage() {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data: articles, error } = await supabase
    .from("articles").select("id, title, body").eq("company_id", company.id).order("title").overrideTypes<Article[]>();
  if (error) throw new Error(`Could not load articles: ${error.message}`);

  return (
    <div className="max-w-2xl space-y-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Articles</h1>
        <p className="text-slate-600">
          Your company&apos;s answers to common problems. The AI uses only these when it drafts a reply, so write exactly
          what your staff would say.
        </p>
      </div>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Add an article</h2>
        {/* The key empties the form after an article is added. */}
        <ArticleForm key={articles.length} />
      </section>
      {articles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Your articles</h2>
          {articles.map((article) => (
            <details key={article.id} className="rounded-xl border border-slate-300 bg-white px-5 py-3">
              <summary className="cursor-pointer font-medium">{article.title}</summary>
              <div className="space-y-4 py-4">
                <ArticleForm article={article} />
                <ActionForm action={deleteArticle} button="Delete this article" buttonStyle={secondaryButton} className="">
                  <input type="hidden" name="id" value={article.id} />
                </ActionForm>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

function ArticleForm({ article }: { article?: Article }) {
  const about = article ? ` of ${article.title}` : " of the new article";
  return (
    <ActionForm action={saveArticle} button={article ? "Save" : "Add article"} buttonStyle={secondaryButton} className="space-y-3">
      {article && <input type="hidden" name="id" value={article.id} />}
      <input
        name="title" required minLength={3} maxLength={120} defaultValue={article?.title}
        aria-label={`Title${about}`} placeholder="Title, for example: Red light on the router" className={`w-full ${inputStyle}`}
      />
      <textarea
        name="body" required minLength={10} maxLength={4000} rows={6} defaultValue={article?.body}
        aria-label={`Answer${about}`} placeholder="The answer, step by step" className={`w-full ${inputStyle}`}
      />
    </ActionForm>
  );
}
