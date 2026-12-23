import { Circle, CircleCheck } from "lucide-react";
import Link from "next/link";
import { linkStyle, Panel } from "@/components/ui";
import { siteUrl } from "@/lib/company-address";
import type { Company } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

// Helps a new admin to get started. Nothing is saved: each step looks at what
// the company already has, and the guide disappears when everything is done.
export async function SetupGuide({ company }: { company: Company }) {
  const supabase = await createClient();
  const has = async (table: "agent_categories" | "articles" | "tickets") => {
    const { data, error } = await supabase.from(table).select("company_id").eq("company_id", company.id).limit(1);
    if (error) throw new Error(`Could not check ${table}: ${error.message}`);
    return data.length > 0;
  };
  const agents = await supabase
    .from("memberships").select("id").eq("company_id", company.id).eq("role", "agent").eq("is_active", true).limit(1);
  if (agents.error) throw new Error(`Could not check the team: ${agents.error.message}`);
  const [hasCategories, hasArticles, hasTickets] = await Promise.all([has("agent_categories"), has("articles"), has("tickets")]);

  const steps = [
    { done: agents.data.length > 0, href: "/desk/team", name: "Add your first agent", why: "New tickets are given to agents automatically." },
    { done: hasCategories, href: "/desk/settings", name: "Choose who handles what", why: "Then each problem goes to the right person." },
    { done: hasArticles, href: "/desk/articles", name: "Write your first article", why: "It helps customers, and the AI uses it to draft replies." },
    { done: hasTickets, href: "/desk/share", name: "Share your chat with customers", why: `They write to you at ${siteUrl("/chat", company.slug)}` },
  ];
  const finished = steps.filter((step) => step.done).length;
  if (finished === steps.length) return null;

  return (
    <Panel title="Get your support desk ready" intro={`${finished} of ${steps.length} steps done.`}>
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.name} className="flex gap-3">
            {step.done
              ? <CircleCheck role="img" aria-label="Done" className="mt-0.5 size-5 shrink-0 text-brand" />
              : <Circle role="img" aria-label="Not done yet" className="mt-0.5 size-5 shrink-0 text-field" />}
            <span className="min-w-0">
              <Link href={step.href} className={linkStyle}>{step.name}</Link>
              <span className="block text-sm wrap-anywhere text-muted">{step.why}</span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
