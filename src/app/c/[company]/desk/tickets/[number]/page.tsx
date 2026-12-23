import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ActionForm } from "@/components/action-form";
import { DraftButton } from "@/components/draft-button";
import { KeepAtEnd } from "@/components/keep-at-end";
import { MessageForm } from "@/components/message-form";
import { TranslateButton } from "@/components/translate-button";
import { Badge, inputStyle, linkStyle, Panel, secondaryButton } from "@/components/ui";
import { requireMember, type Role } from "@/lib/access";
import { triageTicket } from "@/lib/ai/server";
import { formatSize, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  CUSTOMER_STATUS, getNames, isOverdue, PRIORITIES, PRIORITY_NAMES, PRIORITY_TONES, STAFF_STATUS, STATUS_TONES, findTicket,
  type Ticket, type TicketStatus,
} from "@/lib/tickets";
import { assignTicket, changeDetails, changeStatus, sendMessage } from "./actions";
import { translateMessage, writeDraft, type Translation } from "./ai-actions";
import { AI_COLUMNS, AIPanel, type TicketAI } from "./ai-panel";
import { Progress } from "./progress";
import { RatingBox, type Rating } from "./rating";

type Attachment = { id: string; message_id: string; file_name: string; content_type: string; size_bytes: number };
type Message = {
  id: string; author_id: string; author_name: string; from_staff: boolean; is_internal: boolean; body: string; created_at: string;
};

export async function generateMetadata({ params }: PageProps<"/c/[company]/desk/tickets/[number]">): Promise<Metadata> {
  const number = (await params).number;
  return { title: /^\d{1,10}$/.test(number) ? `Ticket #${number}` : "Ticket" };
}

export default async function TicketPage({ params }: PageProps<"/c/[company]/desk/tickets/[number]">) {
  const { company, person, membership } = await requireMember();
  // Digits only: Number() would also accept "1e3" or "0x10".
  const raw = (await params).number;
  if (!/^\d{1,10}$/.test(raw)) notFound();
  const number = Number(raw);
  if (number < 1 || number > 2_000_000_000) notFound();

  const isStaff = membership.role !== "customer";
  const ticket = await findTicket(company.id, number, isStaff);
  if (!ticket) notFound(); // it doesn't exist, or this person may not see it
  // Only staff get the whole row, with the urgency. Customers never receive it.
  const staffTicket = isStaff ? (ticket as Ticket) : null;

  const supabase = await createClient();

  const messages = await supabase
    .from("messages").select("id, author_id, author_name, from_staff, is_internal, body, created_at")
    .eq("ticket_id", ticket.id).order("created_at").overrideTypes<Message[]>();
  if (messages.error) throw new Error(`Could not load messages: ${messages.error.message}`);
  const files = await supabase
    .from("attachments").select("id, message_id, file_name, content_type, size_bytes")
    .in("message_id", messages.data.map((message) => message.id)).order("created_at").overrideTypes<Attachment[]>();
  if (files.error) throw new Error(`Could not load files: ${files.error.message}`);

  // A superadmin can switch the AI off for a company.
  const isAIOn = isStaff && (await isAIEnabled(company.id));
  // Customers get nothing here: the database hides ticket_ai from them.
  const { data: ai } = isAIOn
    ? await supabase.from("ticket_ai").select(AI_COLUMNS).eq("ticket_id", ticket.id).maybeSingle<TicketAI>()
    : { data: null };
  // If the AI was down when the ticket came in, try again now.
  if (isAIOn && !ai && isOlderThanAMinute(ticket.created_at)) after(() => triageTicket(ticket.id));

  const { data: rating } = await supabase
    .from("ratings").select("stars, comment").eq("ticket_id", ticket.id).maybeSingle<Rating>();
  const isDone = ticket.status === "solved" || ticket.status === "closed";
  const statusNames = isStaff ? STAFF_STATUS : CUSTOMER_STATUS;

  return (
    <div className={`grid items-start gap-6 xl:gap-8 ${isStaff ? "xl:grid-cols-[minmax(0,1fr)_18rem]" : "max-w-3xl"}`}>
      <div className="min-w-0 space-y-6">
        <div className="space-y-3">
          <Link href="/desk" className={`inline-flex items-center gap-1.5 ${linkStyle}`}><ArrowLeft aria-hidden className="size-4" /> All tickets</Link>
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{ticket.subject}</h1>
          <p className="flex flex-wrap items-center gap-2 text-muted">
            <span>#{ticket.number}</span>
            <Badge tone={STATUS_TONES[ticket.status]}>{statusNames[ticket.status]}</Badge>
            {staffTicket && <Badge tone={PRIORITY_TONES[staffTicket.priority]}>{PRIORITY_NAMES[staffTicket.priority]}</Badge>}
          </p>
        </div>

        {!isStaff && <Progress ticket={ticket} />}
        {staffTicket && (isAIOn
          ? <AIPanel ticket={staffTicket} ai={ai} messages={messages.data.length} />
          : <p className="text-muted">The AI is switched off for this company, so there are no AI notes or drafts.</p>)}

        <div role="log" aria-label="Conversation">
        <ol className="space-y-4">
          {messages.data.map((message) => (
            <MessageItem
              key={message.id}
              message={message}
              isMine={message.author_id === person.id}
              isChat={!isStaff}
              files={files.data.filter((file) => file.message_id === message.id)}
              // Staff can translate any customer message, while the AI is on.
              translate={isAIOn && !message.from_staff ? translateMessage.bind(null, message.id) : undefined}
            />
          ))}
        </ol>
        {!isStaff && <KeepAtEnd messages={messages.data.length} />}
        </div>

        {(isDone || rating) && <RatingBox ticketId={ticket.id} rating={rating} isCustomer={!isStaff} />}

        {ticket.status === "closed" && !isStaff ? (
          <p className="text-muted">This ticket is closed. Still need help? <Link href="/desk/chat" className={linkStyle}>Start a new chat</Link></p>
        ) : (
          <Panel>
            <MessageForm
              action={sendMessage}
              folder={`${company.id}/${person.id}`}
              label={isStaff ? "Message" : "Your reply"}
              button="Send"
            >
              <input type="hidden" name="ticket_id" value={ticket.id} />
              {isStaff && <ReplyOrNote canReply={ticket.status !== "closed"} />}
              {isAIOn && ticket.status !== "closed" && <DraftButton write={writeDraft.bind(null, ticket.id)} messages={messages.data.length} />}
            </MessageForm>
          </Panel>
        )}
      </div>

      {staffTicket && <StaffPanel companyId={company.id} ticket={staffTicket} myId={person.id} myRole={membership.role} />}
    </div>
  );
}

// Staff choose who will read the message. A note turns the box amber, so that
// nobody mixes them up. This part of the class names does it:
// "when the box contains a ticked note option".
function ReplyOrNote({ canReply }: { canReply: boolean }) {
  const option = "flex cursor-pointer items-center gap-2 rounded-lg border border-field px-4 py-2 font-medium has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";
  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">Who can read this message?</legend>
      <div className="flex flex-wrap gap-2">
        {canReply && (
          <label className={option}>
            <input type="radio" name="is_internal" value="off" defaultChecked className="accent-brand" /> Reply to customer
          </label>
        )}
        <label className={`${option} has-checked:border-amber-700 has-checked:bg-amber-100`}>
          <input type="radio" name="is_internal" value="on" defaultChecked={!canReply} className="accent-amber-700" /> Internal note
        </label>
      </div>
      <p className="hidden rounded-lg bg-amber-100 px-4 py-2 text-amber-900 group-has-[[value=on]:checked]:block">
        Only your team can read this note.
      </p>
      {!canReply && <p className="text-muted">This ticket is closed, so the customer can&apos;t get a reply here. Change the status to open it again.</p>}
    </fieldset>
  );
}

async function isAIEnabled(companyId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("ai_enabled").eq("id", companyId).maybeSingle<{ ai_enabled: boolean }>();
  return data?.ai_enabled ?? false;
}

const isOlderThanAMinute = (date: string) => Date.now() - new Date(date).getTime() > 60_000;

// Customers see a chat, with their own messages on the right.
function MessageItem({ message, isMine, isChat, files, translate }: {
  message: Message; isMine: boolean; isChat: boolean; files: Attachment[];
  translate?: () => Promise<Translation>;
}) {
  const color = message.is_internal
    ? "border-amber-400 bg-amber-50"
    : message.from_staff ? "border-brand-line bg-brand-soft" : "border-line bg-white";

  return (
    <li className={`space-y-3 rounded-xl border px-5 py-4 ${color} ${isChat ? `w-fit max-w-[85%] ${isMine ? "ml-auto rounded-br-sm" : "rounded-bl-sm"}` : ""}`}>
      <p className="flex flex-wrap gap-x-3 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{isMine ? "You" : message.author_name}</span>
        {message.is_internal && <span className="font-semibold text-amber-900">Internal note</span>}
        <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
      </p>
      <p className="whitespace-pre-wrap break-words">{message.body}</p>
      {translate && <TranslateButton translate={translate} />}
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-4">
          {files.map((file) => (
            <li key={file.id}>
              <a href={`/desk/files/${file.id}`} target="_blank" className={linkStyle}>
                {file.content_type.startsWith("image/") && (
                  // eslint-disable-next-line @next/next/no-img-element -- private file behind a short-lived link
                  <img src={`/desk/files/${file.id}`} alt="" className="mb-1 h-40 max-w-full rounded-lg border border-line object-cover" />
                )}
                <span className="break-all">{file.file_name}</span>
              </a>{" "}
              <span className="text-sm text-muted">{formatSize(file.size_bytes)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

async function StaffPanel({ companyId, ticket, myId, myRole }: { companyId: string; ticket: Ticket; myId: string; myRole: Role }) {
  const names = await getNames(companyId, [ticket.customer_id, ticket.assigned_to]);
  const canReassign = myRole === "team_leader" || myRole === "admin";
  const statuses = (Object.keys(STAFF_STATUS) as TicketStatus[]).filter((status) => status !== "new" || ticket.status === "new");

  return (
    <aside aria-label="Ticket details" className="space-y-6 divide-y divide-line rounded-xl border border-line bg-white p-5 *:not-last:pb-6">
      <dl className="space-y-3">
        <Detail name="Customer" value={names.get(ticket.customer_id) ?? "Unknown"} />
        <Detail name="Reported" value={formatTime(ticket.created_at)} />
        {ticket.reply_due_at && (
          <Detail name={isOverdue(ticket) ? "Reply overdue since" : "Reply by"} value={formatTime(ticket.reply_due_at)} isLate={isOverdue(ticket)} />
        )}
        {!canReassign && <Detail name="Assigned to" value={ticket.assigned_to ? names.get(ticket.assigned_to) ?? "Unknown" : "Nobody"} />}
      </dl>

      {!canReassign && !ticket.assigned_to && (
        <ActionForm action={assignTicket} button="Take this ticket" buttonStyle={secondaryButton} className="space-y-3">
          <input type="hidden" name="ticket_id" value={ticket.id} />
          <input type="hidden" name="user_id" value={myId} />
        </ActionForm>
      )}
      {canReassign && <AssignForm companyId={companyId} ticket={ticket} names={names} />}
      <DetailsForm companyId={companyId} ticket={ticket} />

      {/* The key redraws the form when somebody else changes the status. */}
      <ActionForm key={ticket.status} action={changeStatus} button="Change status" buttonStyle={secondaryButton} className="space-y-3">
        <input type="hidden" name="ticket_id" value={ticket.id} />
        <label htmlFor="status" className="block font-medium">Status</label>
        <select id="status" name="status" defaultValue={ticket.status} className={`w-full ${inputStyle}`}>
          {statuses.map((status) => (
            <option key={status} value={status} disabled={status === "new"}>{STAFF_STATUS[status]}</option>
          ))}
        </select>
      </ActionForm>
    </aside>
  );
}

async function AssignForm({ companyId, ticket, names }: { companyId: string; ticket: Ticket; names: Map<string, string> }) {
  const supabase = await createClient();
  const { data: staff, error } = await supabase
    .from("memberships").select("user_id, full_name")
    .eq("company_id", companyId).eq("is_active", true).neq("role", "customer").order("full_name")
    .overrideTypes<{ user_id: string; full_name: string }[]>();
  if (error) throw new Error(`Could not load the team: ${error.message}`);

  return (
    <ActionForm key={ticket.assigned_to} action={assignTicket} button="Assign" buttonStyle={secondaryButton} className="space-y-3">
      <input type="hidden" name="ticket_id" value={ticket.id} />
      <label htmlFor="user_id" className="block font-medium">Assigned to</label>
      <select id="user_id" name="user_id" defaultValue={ticket.assigned_to ?? ""} className={`w-full ${inputStyle}`}>
        <option value="">Nobody</option>
        {/* Someone who left the staff may still have the ticket. */}
        {ticket.assigned_to && !staff.some((member) => member.user_id === ticket.assigned_to) && (
          <option value={ticket.assigned_to} disabled>{names.get(ticket.assigned_to)} (no longer has access)</option>
        )}
        {staff.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name}</option>)}
      </select>
    </ActionForm>
  );
}

async function DetailsForm({ companyId, ticket }: { companyId: string; ticket: Ticket }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories").select("id, name, is_active").eq("company_id", companyId).order("name")
    .overrideTypes<{ id: string; name: string; is_active: boolean }[]>();
  if (error) throw new Error(`Could not load categories: ${error.message}`);
  // A category that is no longer in use still shows on the tickets that have it.
  const categories = data.filter((category) => category.is_active || category.id === ticket.category_id);

  return (
    <ActionForm
      key={`${ticket.category_id} ${ticket.priority}`}
      action={changeDetails} button="Save" buttonStyle={secondaryButton} className="space-y-3"
    >
      <input type="hidden" name="ticket_id" value={ticket.id} />
      <label htmlFor="category_id" className="block font-medium">Category</label>
      <select id="category_id" name="category_id" defaultValue={ticket.category_id ?? ""} className={`w-full ${inputStyle}`}>
        <option value="">None</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
      <label htmlFor="priority" className="block font-medium">Urgency</label>
      <select id="priority" name="priority" defaultValue={ticket.priority} className={`w-full ${inputStyle}`}>
        {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_NAMES[priority]}</option>)}
      </select>
    </ActionForm>
  );
}

function Detail({ name, value, isLate }: { name: string; value: string; isLate?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted">{name}</dt>
      <dd className={`font-medium break-words ${isLate ? "text-red-700" : ""}`}>{value}</dd>
    </div>
  );
}
