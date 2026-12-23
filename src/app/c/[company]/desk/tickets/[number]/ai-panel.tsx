import { Sparkles } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { secondaryButton } from "@/components/ui";
import { PRIORITY_NAMES, type Priority, type Ticket } from "@/lib/tickets";
import { changeDetails } from "./actions";
import { summariseTicket } from "./ai-actions";

export type TicketAI = {
  priority: Priority;
  mood: "calm" | "unhappy" | "angry";
  language: string;
  english: string | null;
  reason: string;
  summary: string | null;
  summary_messages: number | null;
};
export const AI_COLUMNS = "priority, mood, language, english, reason, summary, summary_messages";

const MOODS = { calm: "Calm", unhappy: "Unhappy", angry: "Angry" };
const LONG_CONVERSATION = 4; // messages

// What the AI noticed about this ticket. Only staff see it.
export function AIPanel({ ticket, ai, messages }: { ticket: Ticket; ai: TicketAI | null; messages: number }) {
  if (!ai) return <p className="text-muted">The AI hasn&apos;t sorted this ticket yet. Until it does, the ticket keeps the category it came with, if any.</p>;

  return (
    <section aria-label="AI notes" className="space-y-4 rounded-xl border border-violet-200 bg-violet-50 px-5 py-4">
      <h2 className="flex flex-wrap items-center gap-x-2 font-semibold"><Sparkles aria-hidden className="size-5 text-violet-700" /> AI notes <span className="font-normal text-muted">(can be wrong)</span></h2>
      <p>
        <span className={ai.mood === "angry" ? "font-semibold text-red-700" : "font-medium"}>{MOODS[ai.mood]}</span>, writes {ai.language}. {ai.reason}
      </p>
      {ai.english && (
        <div>
          <h3 className="text-sm text-muted">In English</h3>
          <p className="whitespace-pre-wrap break-words">{ai.english}</p>
        </div>
      )}
      {/* The AI may raise the urgency by itself, but lowering it needs a person. */}
      {ai.priority !== ticket.priority && ticket.status !== "solved" && ticket.status !== "closed" && (
        <ActionForm key={ticket.priority} action={changeDetails} button={`Change to ${PRIORITY_NAMES[ai.priority].toLowerCase()}`} buttonStyle={secondaryButton} className="space-y-2">
          <p>The AI would make this <strong>{PRIORITY_NAMES[ai.priority].toLowerCase()}</strong>, not {PRIORITY_NAMES[ticket.priority].toLowerCase()}.</p>
          <input type="hidden" name="ticket_id" value={ticket.id} />
          <input type="hidden" name="category_id" value={ticket.category_id ?? ""} />
          <input type="hidden" name="priority" value={ai.priority} />
        </ActionForm>
      )}
      {ai.summary && (
        <div>
          <h3 className="text-sm text-muted">Summary of the first {ai.summary_messages} messages</h3>
          <p className="whitespace-pre-wrap break-words">{ai.summary}</p>
        </div>
      )}
      {messages >= LONG_CONVERSATION && ai.summary_messages !== messages && (
        <ActionForm key={messages} action={summariseTicket} button={ai.summary ? "Update the summary" : "Summarise the conversation"} buttonStyle={secondaryButton} className="space-y-2">
          <input type="hidden" name="ticket_id" value={ticket.id} />
        </ActionForm>
      )}
    </section>
  );
}
