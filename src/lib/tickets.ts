import type { Tone } from "@/components/ui";
import { createClient } from "./supabase/server";

export type TicketStatus = "new" | "open" | "waiting" | "solved" | "closed";

export type Priority = "urgent" | "high" | "medium" | "low";
export const PRIORITIES: Priority[] = ["urgent", "high", "medium", "low"];
export const PRIORITY_NAMES: Record<Priority, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };
export const PRIORITY_TONES: Record<Priority, Tone> = { urgent: "red", high: "amber", medium: "blue", low: "grey" };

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

// What a customer may know about their own ticket. Only staff read the tickets
// table; customers read through the database function my_tickets(), which
// leaves out the urgency and the deadline counters.
export type CustomerTicket = Pick<Ticket, "id" | "number" | "subject" | "status" | "category_id" | "reply_due_at" | "created_at" | "updated_at">;
export const CUSTOMER_TICKET_COLUMNS = "id, number, subject, status, category_id, reply_due_at, created_at, updated_at";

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

// Colours for the staff. Amber means that the customer is waiting for us.
export const STATUS_TONES: Record<TicketStatus, Tone> = {
  new: "blue", open: "amber", waiting: "grey", solved: "green", closed: "grey",
};

// The lists in the staff inbox.
export const VIEWS = {
  reply: {
    name: "Needs a reply", statuses: ["new", "open"],
    empty: "Nobody is waiting for a reply", about: "New tickets and customers' answers appear here by themselves.",
  },
  overdue: {
    name: "Overdue", statuses: ["new", "open"],
    empty: "Nothing is overdue", about: "A ticket comes here when its reply time has passed.",
  },
  unassigned: {
    name: "Unassigned", statuses: ["new", "open"],
    empty: "Every ticket has an owner", about: "A ticket comes here when no agent is available.",
  },
  mine: {
    name: "Mine", statuses: ["new", "open", "waiting"],
    empty: "You have no open tickets", about: "Tickets that are assigned to you appear here.",
  },
  waiting: {
    name: "Waiting for customer", statuses: ["waiting"],
    empty: "No customer has to answer", about: "After you reply, the ticket waits here for the customer.",
  },
  done: {
    name: "Solved and closed", statuses: ["solved", "closed"],
    empty: "No solved tickets yet", about: "Solved tickets close by themselves after 7 days.",
  },
} satisfies Record<string, { name: string; statuses: TicketStatus[]; empty: string; about: string }>;
export type View = keyof typeof VIEWS;

export const isView = (value: unknown): value is View => typeof value === "string" && Object.hasOwn(VIEWS, value);

export const isOverdue = (ticket: Pick<Ticket, "reply_due_at">) => ticket.reply_due_at !== null && new Date(ticket.reply_due_at) < new Date();

// One ticket by its number, read the way this person is allowed to read it.
// Returns nothing if it doesn't exist or isn't theirs to see.
export async function findTicket(companyId: string, number: number, isStaff: boolean) {
  const supabase = await createClient();
  const { data, error } = isStaff
    ? await supabase.from("tickets").select(TICKET_COLUMNS).eq("company_id", companyId).eq("number", number).maybeSingle<Ticket>()
    : await supabase.rpc("my_tickets", { p_company_id: companyId }).select(CUSTOMER_TICKET_COLUMNS).eq("number", number).maybeSingle<CustomerTicket>();
  if (error) throw new Error(`Could not load the ticket: ${error.message}`);
  return data;
}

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
