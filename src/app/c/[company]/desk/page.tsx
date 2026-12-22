import Link from "next/link";
import { primaryButton } from "@/components/ui";
import { requireMember, type Company } from "@/lib/access";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_STATUS, getNames, isView, STAFF_STATUS, TICKET_COLUMNS, VIEWS, type Ticket, type View } from "@/lib/tickets";

const LIMIT = 100;

export default async function DeskPage({ searchParams }: PageProps<"/c/[company]/desk">) {
  const { company, person, membership } = await requireMember();
  if (membership.role === "customer") return <CustomerTickets company={company} personId={person.id} />;

  const { show } = await searchParams;
  return <StaffInbox company={company} personId={person.id} view={isView(show) ? show : "reply"} />;
}

async function CustomerTickets({ company, personId }: { company: Company; personId: string }) {
  const supabase = await createClient();
  const { data: tickets, error } = await supabase
    .from("tickets").select(TICKET_COLUMNS)
    .eq("company_id", company.id).eq("customer_id", personId)
    .order("updated_at", { ascending: false }).limit(LIMIT)
    .overrideTypes<Ticket[]>();
  if (error) throw new Error(`Could not load tickets: ${error.message}`);

  return (
    <div className="space-y-6">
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

  // Whoever has waited longest comes first, except in the finished list.
  const { data: tickets, error } = await query
    .order("updated_at", { ascending: view !== "done" }).limit(LIMIT)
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
        details={(ticket) =>
          `${names.get(ticket.customer_id)}, ${ticket.assigned_to ? `with ${names.get(ticket.assigned_to)}` : "nobody assigned"}`}
      />
    </div>
  );
}

function TicketList({ tickets, empty, describe, details }: {
  tickets: Ticket[];
  empty: string;
  describe: (ticket: Ticket) => string;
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
              <span className="font-medium text-teal-800">{describe(ticket)}</span>
              <span className="text-sm text-slate-600 tabular-nums">{formatTime(ticket.updated_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {tickets.length === LIMIT && <p className="text-slate-600">Showing the first {LIMIT} tickets.</p>}
    </>
  );
}
