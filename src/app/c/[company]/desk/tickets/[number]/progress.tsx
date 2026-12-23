import { Check } from "lucide-react";
import { formatTime } from "@/lib/format";
import { isOverdue, type CustomerTicket } from "@/lib/tickets";

const STEPS = ["Received", "In progress", "Solved"];

// Shows customers how far their ticket is, and when to expect an answer. It
// doesn't say how urgent we think the problem is.
export function Progress({ ticket }: { ticket: CustomerTicket }) {
  const step = { new: 0, open: 1, waiting: 1, solved: 2, closed: 2 }[ticket.status];

  return (
    <section aria-label="Progress" className="space-y-4 rounded-xl border border-line bg-white p-5">
      <ol className="flex flex-wrap gap-x-6 gap-y-3">
        {STEPS.map((name, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined} className={`flex items-center gap-2 ${index <= step ? "font-semibold" : "text-muted"}`}>
            <span aria-hidden className={`flex size-6 items-center justify-center rounded-full text-sm ${index <= step ? "bg-brand text-white" : "border border-field"}`}>
              {index < step || step === 2 ? <Check className="size-4" /> : index + 1}
            </span>
            {name}
          </li>
        ))}
      </ol>
      <p>{nextStep(ticket)}</p>
    </section>
  );
}

function nextStep(ticket: CustomerTicket): string {
  if (ticket.status === "closed") return "This ticket is finished.";
  if (ticket.status === "solved") return "We think your problem is solved. If it isn't, write below and the ticket opens again.";
  if (ticket.status === "waiting" || !ticket.reply_due_at) return "We have answered. If you need more help, write below.";
  if (isOverdue(ticket)) return "Sorry, this is taking longer than we planned. Your ticket is not forgotten.";
  return `We aim to reply by ${formatTime(ticket.reply_due_at)}.`;
}
