import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Badge, inputStyle, PageHeader, Panel, secondaryButton } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { deleteArticle, saveArticle } from "./actions";

export const metadata: Metadata = { title: "Articles" };

type Article = { id: string; title: string; body: string; is_public: boolean };

export default async function ArticlesPage() {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data: articles, error } = await supabase
    .from("articles").select("id, title, body, is_public").eq("company_id", company.id).order("title").overrideTypes<Article[]>();
  if (error) throw new Error(`Could not load articles: ${error.message}`);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Articles"
        intro="Your company's answers to common problems. You choose which ones customers can read in your help centre. The AI drafts replies only from those, so it never quotes a staff-only article."
      />
      {articles.length > 0 && (
        <Panel title="Your articles">
          <div className="divide-y divide-line border-y border-line">
          {articles.map((article) => (
            <details key={article.id} className="py-3">
              <summary className="cursor-pointer rounded font-medium focus-visible:outline-2 focus-visible:outline-brand">
                {article.title} <Badge tone={article.is_public ? "green" : "grey"}>{article.is_public ? "Customers and staff" : "Staff only"}</Badge>
              </summary>
              <div className="space-y-4 py-4">
                <ArticleForm article={article} />
                <ActionForm action={deleteArticle} button="Delete this article" buttonStyle={secondaryButton} className="">
                  <input type="hidden" name="id" value={article.id} />
                </ActionForm>
              </div>
            </details>
          ))}
          </div>
        </Panel>
      )}
      <Panel title="Add an article">
        {/* The key empties the form after an article is added. */}
        <ArticleForm key={articles.length} />
      </Panel>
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
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_public" defaultChecked={article?.is_public} className="size-4 accent-brand" />
        Show to customers in the help centre
      </label>
    </ActionForm>
  );
}
