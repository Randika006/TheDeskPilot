import { ActionForm } from "@/components/action-form";
import { inputStyle, primaryButton } from "@/components/ui";
import { rateTicket } from "./actions";

export type Rating = { stars: number; comment: string | null };

const MEANINGS = ["Very bad", "Bad", "OK", "Good", "Very good"];

// Shown on solved tickets. The customer rates once; staff see the result.
export function RatingBox({ ticketId, rating, isCustomer }: { ticketId: string; rating: Rating | null; isCustomer: boolean }) {
  if (rating) {
    return (
      <p className="rounded-xl border border-slate-300 bg-white px-5 py-4">
        <strong>{isCustomer ? "You rated this" : "The customer rated this"} {rating.stars} of 5 ({MEANINGS[rating.stars - 1].toLowerCase()}).</strong>
        {rating.comment && <span className="block whitespace-pre-wrap break-words">{rating.comment}</span>}
      </p>
    );
  }
  if (!isCustomer) return null;

  return (
    <section className="rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
      <ActionForm action={rateTicket} button="Send rating" buttonStyle={primaryButton} className="space-y-4">
        <input type="hidden" name="ticket_id" value={ticketId} />
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-2 font-semibold">Your problem is solved. How was our service?</legend>
          {MEANINGS.map((meaning, index) => (
            <label key={meaning} className="flex items-center gap-2">
              <input type="radio" name="stars" value={index + 1} required className="size-4 accent-teal-800" />
              {index + 1}, {meaning.toLowerCase()}
            </label>
          ))}
        </fieldset>
        <div className="space-y-1.5">
          <label htmlFor="comment" className="block font-medium">Anything to add? (optional)</label>
          <textarea id="comment" name="comment" rows={2} maxLength={1000} className={`w-full ${inputStyle}`} />
        </div>
      </ActionForm>
    </section>
  );
}
