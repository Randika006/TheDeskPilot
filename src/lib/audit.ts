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
};

export function describeChange({ action, table_name, old_data, new_data }: AuditEntry): string {
  const row = new_data ?? old_data ?? {};

  if (table_name === "companies" && action === "INSERT") return `created the company ${row.name}`;
  if (table_name === "memberships" && action === "INSERT") return `${row.full_name} joined as ${show(row.role)}`;
  if (table_name === "invitations") {
    if (action === "INSERT") return `invited ${row.email} as ${show(row.role)}`;
    if (action === "DELETE") return `cancelled the invitation for ${row.email}`;
    if (!old_data?.accepted_at && row.accepted_at) return `accepted the invitation for ${row.email}`;
  }

  const subject = String(row.full_name ?? row.name ?? row.email ?? table_name);
  if (action === "DELETE") return `deleted ${subject}`;

  const changes = Object.keys(row)
    .filter((field) => old_data?.[field] !== new_data?.[field])
    .map((field) => `${FIELD_NAMES[field] ?? field} from ${show(old_data?.[field])} to ${show(new_data?.[field])}`);
  return `changed ${subject}: ${changes.join(", ")}`;
}

function show(value: unknown): string {
  if (value === true) return "on";
  if (value === false) return "off";
  if (value === null || value === undefined) return "empty";
  return String(value).replaceAll("_", " ");
}
