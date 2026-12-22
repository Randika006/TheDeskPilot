import { Inbox, Search, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, EmptyState, inputStyle, linkStyle, PageHeader, primaryButton, secondaryButton } from "@/components/ui";
import { requireMember, type Company } from "@/lib/access";
import { formatShortTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  CUSTOMER_STATUS, getNames, isOverdue, isView, PRIORITY_NAMES, PRIORITY_TONES, STAFF_STATUS, STATUS_TONES, TICKET_COLUMNS,
  VIEWS, type Ticket, type View,
} from "@/lib/tickets";
import { setAvailability } from "./actions";
import { SetupGuide } from "./setup-guide";

export const metadata: Metadata = { title: "Tickets" };

const LIMIT = 50; // tickets on one page

export default async function DeskPage({ searchParams }: PageProps<"/c/[company]/desk">) {
  const { company, person, membership } = await requireMember();
  const { show, search, page } = await searchParams;
  const pageNumber = Math.min(Math.max(Math.floor(Number(page)) || 1, 1), 1000);
  if (membership.role === "customer") return <CustomerTickets company={company} personId={person.id} page={pageNumber} />;

  return (
    <div className="space-y-6">
      {membership.role === "admin" && <SetupGuide company={company} />}
      {membership.role === "agent" && <Availability companyId={company.id} personId={person.id} />}
      <StaffInbox
        company={company} personId={person.id} page={pageNumber}
        view={isView(show) ? show : "reply"} search={typeof search === "string" ? search.trim().slice(0, 150) : ""}
      />
    </div>
  );
}

async function CustomerTickets({ company, personId, page }: { company: Company; personId: string; page: number }) {
  const supabase = await createClient();
  const { data: tickets, error } = await supabase
    .from("tickets").select(TICKET_COLUMNS)
    .eq("company_id", company.id).eq("customer_id", personId)
    .order("updated_at", { ascending: false }).order("number").range(...rangeOf(page))
    .overrideTypes<Ticket[]>();
  if (error) throw new Error(`Could not load tickets: ${error.message}`);
  const { data: invitedRole } = await supabase.rpc("my_invitation", { p_company_id: company.id });

  return (
    <div className="space-y-6">
      {invitedRole && (
        <p className="rounded-xl border border-brand-line bg-brand-soft px-5 py-4">
          {company.name} has invited you to join its team. <Link href="/welcome" className={linkStyle}>See the invitation</Link>
        </p>
      )}
      <PageHeader title="Your tickets" intro="Everything you have reported, and what is happening with it.">
        <Link href="/desk/new" className={primaryButton}>Report a problem</Link>
      </PageHeader>
      {tickets.length === 0 && page === 1 ? (
        <EmptyState icon={<Inbox />} title="You haven't reported any problems yet">
          <p>When something goes wrong, tell us here. You can follow it until it is solved.</p>
        </EmptyState>
      ) : (
        <TicketList tickets={tickets} describe={(ticket) => CUSTOMER_STATUS[ticket.status]} />
      )}
      <Pages page={page} hasMore={tickets.length > LIMIT} link={(number) => `/desk?page=${number}`} />
    </div>
  );
}

async function StaffInbox({ company, personId, view, search, page }: {
  company: Company; personId: string; view: View; search: string; page: number;
}) {
  const supabase = await createClient();

  // One list of the inbox. The same rules choose the tickets and count them.
  const listOf = (list: View, columns: string, options?: { count: "exact"; head: true }) => {
    let query = supabase.from("tickets").select(columns, options)
      .eq("company_id", company.id).in("status", VIEWS[list].statuses);
    if (list === "mine") query = query.eq("assigned_to", personId);
    if (list === "overdue") query = query.lt("reply_due_at", new Date().toISOString());
    return query;
  };
  // A search looks in all lists: for a ticket number, or for words in the title.
  const found = () => {
    const query = supabase.from("tickets").select(TICKET_COLUMNS).eq("company_id", company.id);
    const number = /^#?(\d{1,9})$/.exec(search)?.[1];
    return number ? query.eq("number", Number(number)) : query.ilike("subject", `%${search.replace(/[\\%_]/g, "\\$&")}%`);
  };

  // The next reply that is due comes first. Finished and answered tickets have
  // no deadline, so there the newest change comes first.
  const counted: View[] = ["reply", "overdue", "mine", "waiting"];
  const [{ data: tickets, error }, ...counts] = await Promise.all([
    (search ? found() : listOf(view, TICKET_COLUMNS))
      .order("reply_due_at", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false }).order("number")
      .range(...rangeOf(page)).overrideTypes<Ticket[], { merge: false }>(),
    ...counted.map((list) => listOf(list, "id", { count: "exact", head: true })),
  ]);
  if (error) throw new Error(`Could not load tickets: ${error.message}`);
  const names = await getNames(company.id, tickets.flatMap((ticket) => [ticket.customer_id, ticket.assigned_to]));

  return (
    <div className="space-y-5">
      <PageHeader title="Tickets">
        {/* The words are shown in the web address, so that the back button works. */}
        <form action="/desk" role="search" className="flex w-full gap-2 sm:w-auto">
          <input
            type="search" name="search" key={search} defaultValue={search} maxLength={150} required
            aria-label="Search by title or ticket number" placeholder="Title or ticket number" className={`min-w-0 flex-1 sm:w-64 ${inputStyle}`}
          />
          <button className={secondaryButton}><Search aria-hidden className="size-4" /> Search</button>
        </form>
      </PageHeader>
      {search ? (
        <p>Results for <strong className="break-words">{search}</strong>. <Link href="/desk" className={linkStyle}>Clear the search</Link></p>
      ) : (
        <nav aria-label="Ticket lists" className="flex flex-wrap gap-2">
          {(Object.keys(VIEWS) as View[]).map((key) => {
            const count = counts[counted.indexOf(key)]?.count;
            return (
              <Link
                key={key}
                href={`/desk?show=${key}`}
                aria-current={key === view ? "page" : undefined}
                className="rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-[current=page]:bg-brand aria-[current=page]:text-white"
              >
                {VIEWS[key].name}{count != null && <span className="ml-2 font-normal tabular-nums">{count}</span>}
              </Link>
            );
          })}
        </nav>
      )}
      {tickets.length === 0 ? (
        search
          ? <EmptyState icon={<SearchX />} title="No tickets found"><p>Try fewer words from the title, or the ticket number.</p></EmptyState>
          : <EmptyState icon={<Inbox />} title={VIEWS[view].empty}><p>{VIEWS[view].about}</p></EmptyState>
      ) : (
        <TicketList
          tickets={tickets}
          isStaff
          describe={(ticket) => STAFF_STATUS[ticket.status]}
          details={(ticket) =>
            `${names.get(ticket.customer_id)}, ${ticket.assigned_to ? `with ${names.get(ticket.assigned_to)}` : "nobody assigned"}`}
        />
      )}
      <Pages
        page={page} hasMore={tickets.length > LIMIT}
        link={(number) => `/desk?${new URLSearchParams(search ? { search, page: String(number) } : { show: view, page: String(number) })}`}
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
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-3 ${data.is_available ? "border-brand-line bg-brand-soft" : "border-amber-400 bg-amber-50"}`}>
      <p>{data.is_available ? "You are getting new tickets." : "You are away. New tickets go to other agents."}</p>
      <ActionForm action={setAvailability} button={data.is_available ? "Stop new tickets" : "I'm back"} buttonStyle={secondaryButton} className="">
        <input type="hidden" name="is_available" value={String(!data.is_available)} />
      </ActionForm>
    </div>
  );
}

// One row for each ticket. On a phone the parts of a row go under each other.
function TicketList({ tickets, describe, details, isStaff }: {
  tickets: Ticket[];
  describe: (ticket: Ticket) => string;
  details?: (ticket: Ticket) => string;
  isStaff?: boolean; // only staff see how urgent a ticket is
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
      {tickets.slice(0, LIMIT).map((ticket) => (
        <li key={ticket.id}>
          <Link
            href={`/desk/tickets/${ticket.number}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-5"
          >
            <span className="min-w-0 basis-full md:flex-1 md:basis-0">
              <span className="block font-medium break-words">{ticket.subject}</span>
              <span className="block text-sm text-muted">#{ticket.number}{details && `, ${details(ticket)}`}</span>
            </span>
            {isStaff && (
              <span className="md:w-20"><Badge tone={PRIORITY_TONES[ticket.priority]}>{PRIORITY_NAMES[ticket.priority]}</Badge></span>
            )}
            <span className="md:w-40"><Badge tone={STATUS_TONES[ticket.status]}>{describe(ticket)}</Badge></span>
            <span className={`text-sm tabular-nums md:w-52 md:text-right ${isStaff && isOverdue(ticket) ? "font-semibold text-red-700" : "text-muted"}`}>
              {isStaff && ticket.reply_due_at
                ? `${isOverdue(ticket) ? "Overdue since" : "Reply by"} ${formatShortTime(ticket.reply_due_at)}`
                : `Updated ${formatShortTime(ticket.updated_at)}`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Asks for one ticket too many, to find out if there is another page.
const rangeOf = (page: number): [number, number] => [(page - 1) * LIMIT, page * LIMIT];

function Pages({ page, hasMore, link }: { page: number; hasMore: boolean; link: (page: number) => string }) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pages" className="flex items-center gap-4">
      {page > 1 && <Link href={link(page - 1)} className={secondaryButton}>Previous</Link>}
      <span className="text-muted">Page {page}</span>
      {hasMore && <Link href={link(page + 1)} className={secondaryButton}>Next</Link>}
    </nav>
  );
}
