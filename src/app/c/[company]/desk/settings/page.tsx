import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Field, inputStyle, PageHeader, Panel, secondaryButton } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { PRIORITIES, PRIORITY_NAMES, type Priority } from "@/lib/tickets";
import { renameCompany, saveCategory, saveReplyRules } from "./actions";

export const metadata: Metadata = { title: "Settings" };

type Category = { id: string; name: string; priority: Priority; is_active: boolean };
type Agent = { user_id: string; full_name: string };

export default async function SettingsPage() {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const [rules, categories, agents, links] = await Promise.all([
    supabase.from("reply_rules").select("priority, reply_minutes")
      .eq("company_id", company.id).overrideTypes<{ priority: Priority; reply_minutes: number }[]>(),
    supabase.from("categories").select("id, name, priority, is_active")
      .eq("company_id", company.id).order("name").overrideTypes<Category[]>(),
    supabase.from("memberships").select("user_id, full_name")
      .eq("company_id", company.id).eq("role", "agent").eq("is_active", true).order("full_name").overrideTypes<Agent[]>(),
    supabase.from("agent_categories").select("category_id, user_id")
      .eq("company_id", company.id).overrideTypes<{ category_id: string; user_id: string }[]>(),
  ]);
  if (rules.error || categories.error || agents.error || links.error) throw new Error("Could not load the settings");

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Settings" />

      <Panel title="Company name" intro="Customers see it on every page and in every email. Your web address stays the same.">
        <ActionForm action={renameCompany} button="Save name">
          <Field label="Name" name="company_name" autoComplete="organization" minLength={2} maxLength={80} defaultValue={company.name} />
        </ActionForm>
      </Panel>

      <Panel
        title="Reply times"
        intro="How many minutes a customer may wait for a reply. The agent is warned at 80% of the time, the team leader when it has passed, and the admin at twice the time. New times apply from the next customer message."
      >
        <ActionForm action={saveReplyRules} button="Save reply times">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PRIORITIES.map((priority) => (
              <Field
                key={priority}
                label={PRIORITY_NAMES[priority]}
                name={priority}
                type="number"
                min={1}
                max={43200}
                defaultValue={rules.data.find((rule) => rule.priority === priority)?.reply_minutes}
              />
            ))}
          </div>
        </ActionForm>
      </Panel>

      <Panel
        title="Categories"
        intro="Customers choose one when they report a problem. It sets how urgent the ticket is at first, and which agents get it. If no agent is ticked, or they are all away, any available agent can get it."
      >
        <ul className="divide-y divide-line border-t border-line">
          {categories.data.map((category) => (
            <li key={category.id} className="py-5">
              <CategoryForm
                category={category}
                agents={agents.data}
                chosen={links.data.filter((link) => link.category_id === category.id).map((link) => link.user_id)}
              />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Add a category">
        {/* The key empties the form after a category is added. */}
        <CategoryForm key={categories.data.length} agents={agents.data} chosen={[]} />
      </Panel>
    </div>
  );
}

function CategoryForm({ category, agents, chosen }: { category?: Category; agents: Agent[]; chosen: string[] }) {
  const about = category ? ` of ${category.name}` : " of the new category";

  return (
    <ActionForm action={saveCategory} button={category ? "Save" : "Add category"} buttonStyle={secondaryButton} className="space-y-4">
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="flex flex-wrap items-center gap-4">
        <input
          name="name" required minLength={2} maxLength={60} defaultValue={category?.name}
          aria-label={`Name${about}`} placeholder="Category name" className={`w-full sm:w-72 ${inputStyle}`}
        />
        <select name="priority" aria-label={`Urgency${about}`} defaultValue={category?.priority ?? "medium"} className={inputStyle}>
          {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_NAMES[priority]}</option>)}
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} className="size-4 accent-brand" />
          In use
        </label>
      </div>
      {agents.length > 0 && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1 text-sm text-muted">Agents who handle it</legend>
          {agents.map((agent) => (
            <label key={agent.user_id} className="flex items-center gap-2">
              <input
                type="checkbox" name="agents" value={agent.user_id}
                defaultChecked={chosen.includes(agent.user_id)} className="size-4 accent-brand"
              />
              {agent.full_name}
            </label>
          ))}
        </fieldset>
      )}
    </ActionForm>
  );
}
