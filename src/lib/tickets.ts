import { createClient } from "./supabase/server";

export type TicketStatus = "new" | "open" | "waiting" | "solved" | "closed";

export type Priority = "urgent" | "high" | "medium" | "low";
export const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
export const PRIORITY_NAMES: Record<Priority, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

export type Ticket = {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: Priority;
  category_id: string | null;
  reply_due_at: string | null; // empty when nobody is waiting for a reply
  customer_id: string;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
};
export const TICKET_COLUMNS = 
  "id, number, subject, status, priority, category_id, reply_due_at, customer_id, assigned_to, created_at, updated_at";

// The same status is described from each side's point of view.
export const STAFF_STATUS: Record<TicketStatus, string> = {
  new: "New",
  open: "Needs a reply",
  waiting: "Waiting for customer",
  solved: "Solved",
  closed: "Closed",
};
export const CUSTOMER_STATUS: Record<TicketStatus, string> = {
  new: "Received",
  open: "We're working on it",
  waiting: "Waiting for your reply",
  solved: "Solved",
  closed: "Closed",
};

// The lists in the staff inbox.
export const VIEWS = {
  reply: { name: "Needs a reply", statuses: ["new", "open"] },
  overdue: { name: "Overdue", statuses: ["new", "open"] },
  mine: { name: "Mine", statuses: ["new", "open", "waiting"] },
  waiting: { name: "Waiting for customer", statuses: ["waiting"] },
  done: { name: "Solved and closed", statuses: ["solved", "closed"] },
} satisfies Record<string, { name: string; statuses: TicketStatus[] }>;
export type View = keyof typeof VIEWS;

export const isView = (value: unknown): value is View => typeof value === "string" && Object.hasOwn(VIEWS, value);

export const isOverdue = (ticket: Ticket) => ticket.reply_due_at !== null && new Date(ticket.reply_due_at) < new Date();

// Looks up the names of the people on a page: user id -> name.
export async function getNames(companyId: string, userIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((id) => id !== null))];
  if (ids.length === 0) return new Map();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships").select("user_id, full_name")
    .eq("company_id", companyId).in("user_id", ids)
    .overrideTypes<{ user_id: string; full_name: string }[]>();
  if (error) throw new Error(`Could not load names: ${error.message}`);
  return new Map(data.map((person) => [person.user_id, person.full_name]));
}
