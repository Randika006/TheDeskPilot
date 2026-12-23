// Turns one audit log row into a sentence that an admin can read.

type Row = Record<string, unknown>;
export type AuditEntry = {
  action: string;
  table_name: string;
  old_data: Row | null;
  new_data: Row | null;
};

const FIELD_NAMES: Record<string, string> = {
  name: "name",
  full_name: "name",
  role: "role",
  is_active: "access",
  accepted_at: "accepted",
  status: "status",
  assigned_to: "assigned to",
  priority: "urgency",
  category_id: "category",
  is_available: "getting new tickets",
  reply_minutes: "minutes",
};
// These always change together with something that matters more.
const HIDDEN_FIELDS = ["updated_at", "solved_at", "assigned_at", "waiting_since", "reply_due_at", "escalation_level", "late_replies"];

const ESCALATIONS: Record<number, string> = {
  1: "warned that a reply is due soon on",
  2: "told the team leader that a reply is overdue on",
  3: "told the admin that a customer waited too long on",
};

// names turns an id into a name, for example to show who a ticket went to.
export function describeChange(
  { action, table_name, old_data, new_data }: AuditEntry,
  names = new Map<string, string>(),
): string {
  const row = new_data ?? old_data ?? {};

  if (table_name === "companies" && action === "INSERT") return `created the company ${row.name}`;
  if (table_name === "companies" && action === "UPDATE") {
    if (!old_data?.paused_at && row.paused_at) return `paused the company. Reason: ${row.pause_reason}`;
    if (old_data?.paused_at && !row.paused_at) return "opened the company again";
    // Older entries don't have this field.
    if (old_data?.ai_enabled !== undefined && old_data.ai_enabled !== row.ai_enabled) return `switched the AI ${show(row.ai_enabled)}`;
  }
  if (table_name === "memberships" && action === "INSERT") return `${row.full_name} joined as ${show(row.role)}`;
  if (table_name === "invitations") {
    if (action === "INSERT") return `invited ${row.email} as ${show(row.role)}`;
    if (action === "DELETE") return `cancelled the invitation for ${row.email}`;
    if (!old_data?.accepted_at && row.accepted_at) return `accepted the invitation for ${row.email}`;
  }

  if (table_name === "tickets" && action === "INSERT") return `reported ticket #${row.number}: ${row.subject}`;

  if (table_name === "tickets" && Number(row.escalation_level) > Number(old_data?.escalation_level)) {
    return `${ESCALATIONS[Number(row.escalation_level)]} ticket #${row.number}`;
  }
  if (table_name === "categories" && action === "INSERT") return `added the category ${row.name}`;
  if (table_name === "articles") {
    // Without the text, which can be long.
    return `${{ INSERT: "added", UPDATE: "changed", DELETE: "deleted" }[action] ?? "changed"} the article ${row.title}`;
  }
  if (table_name === "agent_categories") {
    return `${show(row.user_id, names)} ${action === "DELETE" ? "no longer handles" : "now handles"} ${show(row.category_id, names)}`;
  }

  if (table_name === "categories" && action === "UPDATE" && old_data?.is_active !== row.is_active) {
    return row.is_active ? `put the category ${row.name} back in use` : `took the category ${row.name} out of use`;
  }

  const subject = subjectOf(table_name, row);
  if (action === "DELETE") return `deleted ${subject}`;

  const changes = Object.keys(row)
    .filter((field) => !HIDDEN_FIELDS.includes(field) && old_data?.[field] !== new_data?.[field])
    .map((field) => `${FIELD_NAMES[field] ?? field} from ${show(old_data?.[field], names)} to ${show(new_data?.[field], names)}`);
  return `changed ${subject}: ${changes.join(", ")}`;
}

function subjectOf(table: string, row: Row): string {
  if (table === "tickets") return `ticket #${row.number}`;
  if (table === "reply_rules") return `the reply time for ${row.priority} tickets`;
  return String(row.full_name ?? row.name ?? row.email ?? table);
}

function show(value: unknown, names?: Map<string, string>): string {
  if (value === true) return "on";
  if (value === false) return "off";
  if (value === null || value === undefined) return "empty";
  return names?.get(String(value)) ?? String(value).replaceAll("_", " ");
}
