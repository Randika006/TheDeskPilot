import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { describeChange, type AuditEntry } from "@/lib/audit";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit log" };

type Entry = AuditEntry & { id: number; actor_id: string | null; created_at: string };

// Only DeskPilot itself can change a company without belonging to it.
function whoDid(entry: Entry, names: Map<string, string>): string {
  if (!entry.actor_id) return "System";
  return names.get(entry.actor_id) ?? (entry.table_name === "companies" ? "DeskPilot" : "Unknown person");
}

export default async function AuditPage() {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const [entries, people, categories] = await Promise.all([
    supabase.from("audit_log").select("id, actor_id, action, table_name, old_data, new_data, created_at")
      .eq("company_id", company.id).order("id", { ascending: false }).limit(100).overrideTypes<Entry[]>(),
    supabase.from("memberships").select("user_id, full_name")
      .eq("company_id", company.id).overrideTypes<{ user_id: string; full_name: string }[]>(),
    supabase.from("categories").select("id, name")
      .eq("company_id", company.id).overrideTypes<{ id: string; name: string }[]>(),
  ]);
  if (entries.error || people.error || categories.error) throw new Error("Could not load the audit log");
  const names = new Map([
    ...people.data.map((person) => [person.user_id, person.full_name] as const),
    ...categories.data.map((category) => [category.id, category.name] as const),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Audit log" intro="The latest 100 changes, newest first. Nobody can edit this list." />
      <Panel><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Changes">
        <table className="w-full text-left">
          <thead className="border-b border-field">
            <tr><th className="py-2 pr-6">When</th><th className="py-2 pr-6">Who</th><th className="py-2">What</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.data.map((entry) => (
              <tr key={entry.id} className="align-top">
                <td className="py-3 pr-6 whitespace-nowrap text-muted tabular-nums">{formatTime(entry.created_at)}</td>
                <td className="py-3 pr-6">{whoDid(entry, names)}</td>
                <td className="py-3">{describeChange(entry, names)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Panel>
    </div>
  );
}
