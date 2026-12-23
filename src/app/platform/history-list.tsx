import { Table } from "@/components/ui";
import { describeChange, type AuditEntry } from "@/lib/audit";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Entry = AuditEntry & { id: number; created_at: string; company: string; actor: string | null };

// What superadmins changed, for one company or for all.
export async function HistoryList({ companyId }: { companyId?: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_history", companyId ? { p_company_id: companyId } : {});
  if (error) throw new Error(`Could not load the history: ${error.message}`);
  const entries = data as Entry[];
  if (entries.length === 0) return <p className="text-muted">Nothing has been changed yet.</p>;

  return (
    <Table
      label="Changes by superadmins"
      heads={["When", "Who", "Company", "What"]}
      rows={entries.map((entry) => [formatTime(entry.created_at), entry.actor ?? "System", entry.company, describeChange(entry)])}
    />
  );
}
