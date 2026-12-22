import type { Metadata } from "next";
import { requireMember } from "@/lib/access";
import { describeChange, type AuditEntry } from "@/lib/audit";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit log" };

type Entry = AuditEntry & { id: number; actor_id: string | null; created_at: string };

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
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Audit log</h1>
        <p className="text-slate-600">The latest 100 changes, newest first. Nobody can edit this list.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="border-b border-slate-400">
            <tr><th className="py-2 pr-6">When</th><th className="py-2 pr-6">Who</th><th className="py-2">What</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-300">
            {entries.data.map((entry) => (
              <tr key={entry.id} className="align-top">
                <td className="py-3 pr-6 whitespace-nowrap text-slate-600 tabular-nums">{formatTime(entry.created_at)}</td>
                <td className="py-3 pr-6">{entry.actor_id ? names.get(entry.actor_id) ?? "Unknown person" : "System"}</td>
                <td className="py-3">{describeChange(entry, names)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
