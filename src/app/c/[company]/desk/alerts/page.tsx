import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { linkStyle, secondaryButton } from "@/components/ui";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { markAlertsRead } from "../actions";

export const metadata: Metadata = { title: "Alerts" };

type Alert = {
  id: string;
  ticket_id: string;
  kind: "assigned" | "no_agent" | "due_soon" | "overdue" | "very_late";
  created_at: string;
  read_at: string | null;
};

const TEXT: Record<Alert["kind"], string> = {
  assigned: "This ticket is now yours",
  no_agent: "No agent is available for this new ticket",
  due_soon: "The customer needs a reply soon",
  overdue: "The reply is overdue",
  very_late: "The customer has waited twice as long as allowed",
};

export default async function AlertsPage() {
  const { company, person } = await requireMember(STAFF_ROLES);
  const supabase = await createClient();
  const alerts = await supabase
    .from("alerts").select("id, ticket_id, kind, created_at, read_at")
    .eq("company_id", company.id).eq("user_id", person.id)
    .order("created_at", { ascending: false }).limit(50).overrideTypes<Alert[]>();
  if (alerts.error) throw new Error(`Could not load alerts: ${alerts.error.message}`);

  const tickets = await supabase
    .from("tickets").select("id, number, subject")
    .in("id", [...new Set(alerts.data.map((alert) => alert.ticket_id))])
    .overrideTypes<{ id: string; number: number; subject: string }[]>();
  if (tickets.error) throw new Error(`Could not load tickets: ${tickets.error.message}`);
  const ticketById = new Map(tickets.data.map((ticket) => [ticket.id, ticket]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Alerts</h1>
        {alerts.data.some((alert) => !alert.read_at) && (
          <ActionForm action={markAlertsRead} button="Mark all as read" buttonStyle={secondaryButton} className="" />
        )}
      </div>
      {alerts.data.length === 0 && <p className="text-slate-600">No alerts yet.</p>}
      <ul className="divide-y divide-slate-300 border-y border-slate-300">
        {alerts.data.map((alert) => {
          const ticket = ticketById.get(alert.ticket_id);
          return (
            <li key={alert.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-4">
              <span className="min-w-0 basis-full sm:flex-1">
                <span className={alert.read_at ? "" : "font-semibold"}>{TEXT[alert.kind]}</span>
                {ticket && (
                  <Link href={`/desk/tickets/${ticket.number}`} className={`block break-words ${linkStyle}`}>
                    #{ticket.number} {ticket.subject}
                  </Link>
                )}
              </span>
              {!alert.read_at && <span className="font-medium text-teal-800">New</span>}
              <span className="text-sm text-slate-600 tabular-nums">{formatTime(alert.created_at)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
