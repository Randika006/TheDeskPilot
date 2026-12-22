import { notFound } from "next/navigation";
import { cache } from "react";
import { getCompany } from "./access";
import { createClient } from "./supabase/server";

export type HelpArticle = { id: string; title: string; body: string };

// The company and the articles that everybody may read. cache() means the
// database is asked only once per page.
export const getHelp = cache(async () => {
  const company = await getCompany();
  if (!company) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_help_articles", { p_slug: company.slug });
  if (error) throw new Error(`Could not load the help articles: ${error.message}`);
  return { company, articles: data as HelpArticle[] };
});

// The articles that contain every word of the search.
export function searchHelp(articles: HelpArticle[], search: string): HelpArticle[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return articles.filter(({ title, body }) => {
    const text = `${title} ${body}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
