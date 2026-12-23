import { ROLE_NAMES, type Company, type Role } from "./access";
import { siteUrl } from "./company-address";
import { toHtml, toText, type Email } from "./email-design";
import { createClient } from "./supabase/server";

// Sends emails through Resend. The database decides who gets one and how often:
// see supabase/migrations/..._emails_and_accounts.sql

// Returns true if the email was accepted. A problem is written in the server
// log, and never stops the work that the email is about.
async function sendEmail(to: string, subject: string, email: Email): Promise<boolean> {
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
        html: toHtml(email),
        text: toText(email),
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

  await sendEmail(data.email, `${company.name} replied to ticket #${data.number}`, {
    preview: `There is an answer to "${data.subject}".`,
    title: `${company.name} has replied`,
    text: [`There is a new answer on your ticket #${data.number}, "${data.subject}".`, "Read it and write back on your ticket page."],
    button: { name: "Read the reply", url: siteUrl(`/desk/tickets/${data.number}`, company.slug) },
    notes: ["To keep your messages private, the reply isn't shown in this email."],
  });
}

// Staff have just marked a ticket solved: ask the customer to rate the service.
export async function emailSolved(company: Company, ticketId: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("start_solved_email", { p_ticket_id: ticketId }).maybeSingle<{ email: string; number: number; subject: string }>();
  if (error) return console.error("Could not start an email:", error.message);
  if (!data) return; // already sent, or the limit is reached

  await sendEmail(data.email, `${company.name} solved ticket #${data.number}`, {
    preview: `"${data.subject}" is solved. How was the service?`,
    title: "Your problem is solved",
    text: [`${company.name} has marked your ticket #${data.number}, "${data.subject}", as solved.`, "Tell us how the service was, or write back if the problem isn't solved."],
    button: { name: "Rate the service", url: siteUrl(`/desk/tickets/${data.number}`, company.slug) },
    notes: ["If you write back, the ticket opens again."],
  });
}

export async function emailInvitation(company: Company, invitation: { id: string; email: string; role: Role }): Promise<boolean> {
  const supabase = await createClient();
  const { data: isAllowed, error } = await supabase.rpc("start_invitation_email", { p_invitation_id: invitation.id });
  if (error) console.error("Could not start an email:", error.message);
  if (!isAllowed) return false;

  return sendEmail(invitation.email, `${company.name} invites you to its support team`, {
    preview: `Join as ${ROLE_NAMES[invitation.role]}. The invitation works for 7 days.`,
    title: `Join the ${company.name} support team`,
    text: [
      `${company.name} uses DeskPilot to answer its customers, and has invited you to join. Your role: ${ROLE_NAMES[invitation.role]}.`,
      `Create an account with this email address, ${invitation.email}. If you already have one, log in there instead.`,
    ],
    button: { name: "Create my account", url: siteUrl("/signup", company.slug) },
    notes: ["The invitation works for 7 days.", `If you don't know ${company.name}, ignore this email.`],
  });
}
