import { siteUrl } from "./company-address";
import { createClient } from "./supabase/server";
import { ROLE_NAMES, type Company, type Role } from "./access";

// Sends emails through Resend. The database decides who gets one and how often:
// see supabase/migrations/..._emails_and_accounts.sql. Emails are plain text,
// so nothing that a person typed can turn into a link or a picture.

// Returns true if the email was accepted. A problem is written in the server
// log, and never stops the work that the email is about.
export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false; // emails are switched off
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: "DeskPilot <no-reply@mail.thedeskpilot.net>",
        to,
        subject: subject.replace(/\s+/g, " "), // a subject is always one line
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("An email was not sent. Resend answered", response.status);
    return response.ok;
  } catch (error) {
    console.error("An email was not sent:", error);
    return false;
  }
}

// Tells a customer that staff have replied. The reply itself stays on the site.
export async function emailCustomer(company: Company, ticketId: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("start_reply_email", { p_ticket_id: ticketId }).maybeSingle<{ email: string; number: number; subject: string }>();
  if (error) return console.error("Could not start an email:", error.message);
  if (!data) return; // no email is needed, or the limit is reached

  await sendEmail({
    to: data.email,
    subject: `${company.name} replied to ticket #${data.number}`,
    text: `${company.name} has replied to your ticket "${data.subject}".

Read the reply and answer here:
${siteUrl(`/desk/tickets/${data.number}`, company.slug)}

Please don't answer this email. Nobody reads it.`,
  });
}

export async function emailInvitation(company: Company, invitation: { id: string; email: string; role: Role }): Promise<boolean> {
  const supabase = await createClient();
  const { data: isAllowed, error } = await supabase.rpc("start_invitation_email", { p_invitation_id: invitation.id });
  if (error) console.error("Could not start an email:", error.message);
  if (!isAllowed) return false;

  return sendEmail({
    to: invitation.email,
    subject: `${company.name} invites you to its support team`,
    text: `${company.name} has invited you to join its support team on DeskPilot. Your role: ${ROLE_NAMES[invitation.role]}.

Create an account with this email address (${invitation.email}):
${siteUrl("/signup", company.slug)}

If you already have an account, log in there instead. The invitation works for 7 days.
If you don't know ${company.name}, ignore this email.`,
  });
}
