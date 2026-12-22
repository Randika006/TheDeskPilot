import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ActionForm } from "@/components/action-form";
import { DraftButton } from "@/components/draft-button";
import { MessageForm } from "@/components/message-form";
import { inputStyle, linkStyle, secondaryButton } from "@/components/ui";
import { requireMember, type Role } from "@/lib/access";
import { triageTicket } from "@/lib/ai/server";
import { formatSize, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  CUSTOMER_STATUS, getNames, isOverdue, PRIORITIES, PRIORITY_NAMES, STAFF_STATUS, TICKET_COLUMNS, type Ticket, type TicketStatus,
} from "@/lib/tickets";
import { assignTicket, changeDetails, changeStatus, sendMessage } from "./actions";
import { writeDraft } from "./ai-actions";
import { AI_COLUMNS, AIPanel, type TicketAI } from "./ai-panel";
import { RatingBox, type Rating } from "./rating";

type Attachment = { id: string; message_id: string; file_name: string; content_type: string; size_bytes: number };
type Message = {
  id: string; author_id: string; author_name: string; from_staff: boolean; is_internal: boolean; body: string; created_at: string;
};

export async function generateMetadata({ params }: PageProps<"/c/[company]/desk/tickets/[number]">): Promise<Metadata> {
  return { title: `Ticket #${(await params).number}` };
}

export default async function TicketPage({ params }: PageProps<"/c/[company]/desk/tickets/[number]">) {
  const { company, person, membership } = await requireMember();
  const number = Number((await params).number);
  if (!Number.isSafeInteger(number) || number < 1 || number > 2_000_000_000) notFound();

  const supabase = await createClient();
  const { data: ticket, error } = await supabase
    .from("tickets").select(TICKET_COLUMNS)
    .eq("company_id", company.id).eq("number", number)
    .maybeSingle<Ticket>();
  if (error) throw new Error(`Could not load the ticket: ${error.message}`);
  if (!ticket) notFound(); // it doesn't exist, or this person may not see it

  const messages = await supabase
    .from("messages").select("id, author_id, author_name, from_staff, is_internal, body, created_at")
    .eq("ticket_id", ticket.id).order("created_at").overrideTypes<Message[]>();
  if (messages.error) throw new Error(`Could not load messages: ${messages.error.message}`);
  const files = await supabase
    .from("attachments").select("id, message_id, file_name, content_type, size_bytes")
    .in("message_id", messages.data.map((message) => message.id)).order("created_at").overrideTypes<Attachment[]>();
  if (files.error) throw new Error(`Could not load files: ${files.error.message}`);

  const isStaff = membership.role !== "customer";
  // Customers get nothing here: the database hides ticket_ai from them.
  const { data: ai } = isStaff
    ? await supabase.from("ticket_ai").select(AI_COLUMNS).eq("ticket_id", ticket.id).maybeSingle<TicketAI>()
    : { data: null };
  // If the AI was down when the ticket came in, try again now.
  if (isStaff && !ai && isOlderThanAMinute(ticket.created_at)) after(() => triageTicket(ticket.id));

  const { data: rating } = await supabase
    .from("ratings").select("stars, comment").eq("ticket_id", ticket.id).maybeSingle<Rating>();
  const isDone = ticket.status === "solved" || ticket.status === "closed";
  const statusNames = isStaff ? STAFF_STATUS : CUSTOMER_STATUS;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="min-w-0 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-balance break-words">{ticket.subject}</h1>
          <p className="text-slate-600">
            Ticket #{ticket.number}, <span className="font-medium text-teal-800">{statusNames[ticket.status]}</span>
          </p>
        </div>

        {isStaff && <AIPanel ticket={ticket} ai={ai} messages={messages.data.length} />}

        <ol role="log" aria-label="Conversation" className="space-y-5">
          {messages.data.map((message) => (
            <MessageItem
              key={message.id}
              message={message}
              isMine={message.author_id === person.id}
              files={files.data.filter((file) => file.message_id === message.id)}
            />
          ))}
        </ol>

        {(isDone || rating) && <RatingBox ticketId={ticket.id} rating={rating} isCustomer={!isStaff} />}

        {ticket.status === "closed" && !isStaff ? (
          <p className="text-slate-600">This ticket is closed. If you still need help, report a new problem.</p>
        ) : (
          <MessageForm
            action={sendMessage}
            folder={`${company.id}/${person.id}`}
            label={isStaff ? "Message" : "Your reply"}
            button="Send"
          >
            <input type="hidden" name="ticket_id" value={ticket.id} />
            {isStaff && (
              <>
                {ticket.status !== "closed" && <DraftButton write={writeDraft.bind(null, ticket.id)} messages={messages.data.length} />}
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="is_internal" className="size-4 accent-teal-800" />
                  Internal note: the customer won&apos;t see it
                </label>
              </>
            )}
          </MessageForm>
        )}
      </div>

      {isStaff && <StaffPanel companyId={company.id} ticket={ticket} myId={person.id} myRole={membership.role} />}
    </div>
  );
}

const isOlderThanAMinute = (date: string) => Date.now() - new Date(date).getTime() > 60_000;

function MessageItem({ message, isMine, files }: { message: Message; isMine: boolean; files: Attachment[] }) {
  const color = message.is_internal
    ? "border-amber-400 bg-amber-50"
    : message.from_staff ? "border-teal-200 bg-teal-50" : "border-slate-300 bg-white";

  return (
    <li className={`space-y-3 rounded-xl border px-5 py-4 ${color}`}>
      <p className="flex flex-wrap gap-x-3 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{isMine ? "You" : message.author_name}</span>
        {message.is_internal && <span className="font-semibold text-amber-900">Internal note</span>}
        <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
      </p>
      <p className="whitespace-pre-wrap break-words">{message.body}</p>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-4">
          {files.map((file) => (
            <li key={file.id}>
              <a href={`/desk/files/${file.id}`} target="_blank" className={linkStyle}>
                {file.content_type.startsWith("image/") && (
                  // eslint-disable-next-line @next/next/no-img-element -- private file behind a short-lived link
                  <img src={`/desk/files/${file.id}`} alt="" className="mb-1 h-40 max-w-full rounded-lg border border-slate-300 object-cover" />
                )}
                <span className="break-all">{file.file_name}</span>
              </a>{" "}
              <span className="text-sm text-slate-600">{formatSize(file.size_bytes)}</span>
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
    <aside aria-label="Ticket details" className="space-y-8">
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
      <dt className="text-sm text-slate-600">{name}</dt>
      <dd className={`font-medium break-words ${isLate ? "text-red-700" : ""}`}>{value}</dd>
    </div>
  );
}
