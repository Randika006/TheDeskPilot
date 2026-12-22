import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Field, inputStyle, secondaryButton } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { PRIORITIES, PRIORITY_NAMES, type Priority } from "@/lib/tickets";
import { saveCategory, saveReplyRules } from "./actions";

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
    <div className="space-y-12">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>

      <section className="max-w-2xl space-y-4">
        <h2 className="text-xl font-semibold">Reply times</h2>
        <p className="text-slate-600">
          How many minutes a customer may wait for a reply. The agent is warned at 80% of the time, the team leader when
          it has passed, and the admin at twice the time. New times apply from the next customer message.
        </p>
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
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Categories</h2>
        <p className="max-w-2xl text-slate-600">
          Customers choose one when they report a problem. It sets how urgent the ticket is at first, and which agents
          get it. If no agent is ticked, or they are all away, any available agent can get it.
        </p>
        <ul className="divide-y divide-slate-300 border-y border-slate-300">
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
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Add a category</h2>
        {/* The key empties the form after a category is added. */}
        <CategoryForm key={categories.data.length} agents={agents.data} chosen={[]} />
      </section>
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
          <input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} className="size-4 accent-teal-800" />
          In use
        </label>
      </div>
      {agents.length > 0 && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1 text-sm text-slate-600">Agents who handle it</legend>
          {agents.map((agent) => (
            <label key={agent.user_id} className="flex items-center gap-2">
              <input
                type="checkbox" name="agents" value={agent.user_id}
                defaultChecked={chosen.includes(agent.user_id)} className="size-4 accent-teal-800"
              />
              {agent.full_name}
            </label>
          ))}
        </fieldset>
      )}
    </ActionForm>
  );
}
