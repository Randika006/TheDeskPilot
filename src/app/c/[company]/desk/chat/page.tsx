import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MessageForm } from "@/components/message-form";
import { Badge, linkStyle, PageHeader, Panel } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_STATUS, CUSTOMER_TICKET_COLUMNS, STATUS_TONES, type CustomerTicket } from "@/lib/tickets";
import { createTicket } from "../new/actions";

export const metadata: Metadata = { title: "New chat" };

const SHOWN = 3; // open conversations

// Starts a conversation with one box. Behind it is a normal ticket: the start of
// the message becomes its title, and the AI chooses the category.
export default async function NewChatPage() {
  const { company, person, membership } = await requireMember(["customer"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("my_tickets", { p_company_id: company.id }).select(CUSTOMER_TICKET_COLUMNS).in("status", ["new", "open", "waiting"])
    .order("updated_at", { ascending: false }).limit(SHOWN);
  if (error) throw new Error(`Could not load your conversations: ${error.message}`);
  const open = data as CustomerTicket[];

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={`Hello ${membership.full_name}, how can we help?`} intro="Write in English, Sinhala or Tamil. A person will read it and answer here." />
      {open.length > 0 && (
        <Panel title="Continue a conversation">
          <ul className="divide-y divide-line border-t border-line">
            {open.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/desk/tickets/${ticket.number}`} className="flex items-center gap-3 py-3 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
                  <span className="min-w-0 flex-1 font-medium break-words">{ticket.subject}</span>
                  <Badge tone={STATUS_TONES[ticket.status]}>{CUSTOMER_STATUS[ticket.status]}</Badge>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <p><Link href="/desk" className={linkStyle}>See all your conversations</Link></p>
        </Panel>
      )}
      <Panel>
        <MessageForm action={createTicket} folder={`${company.id}/${person.id}`} label={open.length > 0 ? "Something else? Write a new message" : "Your message"} button="Send" />
      </Panel>
      <p className="text-muted">
        You can also <Link href="/desk/new" className={linkStyle}>fill in a form</Link> with a title and a category.
      </p>
    </div>
  );
}
