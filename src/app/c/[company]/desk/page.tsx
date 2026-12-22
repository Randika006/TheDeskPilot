import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { linkStyle, primaryButton, secondaryButton } from "@/components/ui";
import { requireMember, type Company } from "@/lib/access";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  CUSTOMER_STATUS, getNames, isOverdue, isView, PRIORITY_NAMES, STAFF_STATUS, TICKET_COLUMNS, VIEWS, type Ticket, type View,
} from "@/lib/tickets";
import { setAvailability } from "./actions";

export const metadata: Metadata = { title: "Tickets" };

const LIMIT = 100;

export default async function DeskPage({ searchParams }: PageProps<"/c/[company]/desk">) {
  const { company, person, membership } = await requireMember();
  if (membership.role === "customer") return <CustomerTickets company={company} personId={person.id} />;

  const { show } = await searchParams;
  return (
    <div className="space-y-6">
      {membership.role === "agent" && <Availability companyId={company.id} personId={person.id} />}
      <StaffInbox company={company} personId={person.id} view={isView(show) ? show : "reply"} />
    </div>
  );
}

async function CustomerTickets({ company, personId }: { company: Company; personId: string }) {
  const supabase = await createClient();
  const { data: tickets, error } = await supabase
    .from("tickets").select(TICKET_COLUMNS)
    .eq("company_id", company.id).eq("customer_id", personId)
    .order("updated_at", { ascending: false }).limit(LIMIT)
    .overrideTypes<Ticket[]>();
  if (error) throw new Error(`Could not load tickets: ${error.message}`);
  const { data: invitedRole } = await supabase.rpc("my_invitation", { p_company_id: company.id });

  return (
    <div className="space-y-6">
      {invitedRole && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
          {company.name} has invited you to join its team. <Link href="/welcome" className={linkStyle}>See the invitation</Link>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Your tickets</h1>
        <Link href="/desk/new" className={primaryButton}>Report a problem</Link>
      </div>
      <TicketList
        tickets={tickets}
        empty="You haven't reported any problems yet."
        describe={(ticket) => CUSTOMER_STATUS[ticket.status]}
      />
    </div>
  );
}

async function StaffInbox({ company, personId, view }: { company: Company; personId: string; view: View }) {
  const supabase = await createClient();
  let query = supabase.from("tickets").select(TICKET_COLUMNS)
    .eq("company_id", company.id).in("status", VIEWS[view].statuses);
  if (view === "mine") query = query.eq("assigned_to", personId);

  if (view === "overdue") query = query.lt("reply_due_at", new Date().toISOString());

  // The next reply that is due comes first. Finished and answered tickets have
  // no deadline, so there the newest change comes first.
  const { data: tickets, error } = await query
    .order("reply_due_at", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false }).limit(LIMIT)
    .overrideTypes<Ticket[]>();
  if (error) throw new Error(`Could not load tickets: ${error.message}`);
  const names = await getNames(company.id, tickets.flatMap((ticket) => [ticket.customer_id, ticket.assigned_to]));

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Tickets</h1>
      <nav aria-label="Ticket lists" className="flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([key, { name }]) => (
          <Link
            key={key}
            href={`/desk?show=${key}`}
            aria-current={key === view ? "page" : undefined}
            className="rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-[current=page]:bg-teal-800 aria-[current=page]:text-white"
          >
            {name}
          </Link>
        ))}
      </nav>
      <TicketList
        tickets={tickets}
        empty="No tickets in this list."
        describe={(ticket) => STAFF_STATUS[ticket.status]}
        urgency={(ticket) => PRIORITY_NAMES[ticket.priority]}
        details={(ticket) =>
          `${names.get(ticket.customer_id)}, ${ticket.assigned_to ? `with ${names.get(ticket.assigned_to)}` : "nobody assigned"}`}
      />
    </div>
  );
}

async function Availability({ companyId, personId }: { companyId: string; personId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships").select("is_available")
    .eq("company_id", companyId).eq("user_id", personId).single<{ is_available: boolean }>();
  if (error) throw new Error(`Could not load your availability: ${error.message}`);

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-3 ${data.is_available ? "border-teal-200 bg-teal-50" : "border-amber-400 bg-amber-50"}`}>
      <p>{data.is_available ? "You are getting new tickets." : "You are away. New tickets go to other agents."}</p>
      <ActionForm action={setAvailability} button={data.is_available ? "Stop new tickets" : "I'm back"} buttonStyle={secondaryButton} className="">
        <input type="hidden" name="is_available" value={String(!data.is_available)} />
      </ActionForm>
    </div>
  );
}

function TicketList({ tickets, empty, describe, urgency, details }: {
  tickets: Ticket[];
  empty: string;
  describe: (ticket: Ticket) => string;
  urgency?: (ticket: Ticket) => string; // only staff see how urgent it is
  details?: (ticket: Ticket) => string;
}) {
  if (tickets.length === 0) return <p className="text-slate-600">{empty}</p>;

  return (
    <>
      <ul className="divide-y divide-slate-300 border-y border-slate-300">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link
              href={`/desk/tickets/${ticket.number}`}
              className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-4 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              <span className="min-w-0 basis-full sm:flex-1">
                <span className="font-medium break-words">#{ticket.number} {ticket.subject}</span>
                {details && <span className="block text-sm text-slate-600">{details(ticket)}</span>}
              </span>
              {urgency && (
                <span className={ticket.priority === "urgent" ? "font-semibold text-red-700" : "text-slate-700"}>{urgency(ticket)}</span>
              )}
              <span className="font-medium text-teal-800">{describe(ticket)}</span>
              {urgency && ticket.reply_due_at ? (
                <span className={`text-sm tabular-nums ${isOverdue(ticket) ? "font-semibold text-red-700" : "text-slate-600"}`}>
                  {isOverdue(ticket) ? "Overdue since" : "Reply by"} {formatTime(ticket.reply_due_at)}
                </span>
              ) : (
                <span className="text-sm text-slate-600 tabular-nums">{formatTime(ticket.updated_at)}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {tickets.length === LIMIT && <p className="text-slate-600">Showing the first {LIMIT} tickets.</p>}
    </>
  );
}
