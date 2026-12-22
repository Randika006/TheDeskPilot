import { MessageForm } from "@/components/message-form";
import { Field } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createTicket } from "./actions";

export default async function NewTicketPage() {
  const { company, person } = await requireMember(["customer"]);

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Report a problem</h1>
      <MessageForm action={createTicket} folder={`${company.id}/${person.id}`} label="What happened?" button="Send report">
        <Field label="Title" name="subject" minLength={3} maxLength={150} hint="For example: No internet since this morning." />
      </MessageForm>
    </div>
  );
}
