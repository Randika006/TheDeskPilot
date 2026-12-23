"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { draftReply, summarise, translate, type Line } from "@/lib/ai/conversation";
import { runAI, saveDraft, saveSummary } from "@/lib/ai/server";
import { createClient } from "@/lib/supabase/server";

// Loads a conversation as this staff member. If they may not see the ticket,
// the database returns nothing and the AI is never asked. The company matters:
// someone can be staff here and a customer of the company that has the ticket.
async function loadConversation(companyId: string, ticketId: string) {
  const supabase = await createClient();
  const [ticket, messages] = await Promise.all([
    supabase.from("tickets").select("subject").eq("company_id", companyId).eq("id", ticketId).maybeSingle<{ subject: string }>(),
    supabase.from("messages").select("body, from_staff, is_internal")
      .eq("company_id", companyId).eq("ticket_id", ticketId).order("created_at")
      .overrideTypes<{ body: string; from_staff: boolean; is_internal: boolean }[]>(),
  ]);
  if (!ticket.data || !messages.data?.length) throw new Error("Ticket not found");

  const lines: Line[] = messages.data.map((message) => ({
    from: message.is_internal ? "staff note" : message.from_staff ? "staff" : "customer",
    text: message.body,
  }));
  return { subject: ticket.data.subject, lines };
}

export async function summariseTicket(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(STAFF_ROLES);
  const ticketId = String(form.get("ticket_id"));
  try {
    const { subject, lines } = await loadConversation(company.id, ticketId);
    const summary = await runAI("summary", company.id, () => summarise(subject, lines));
    await saveSummary(ticketId, `Problem: ${summary.problem}\nDone: ${summary.done}\nNext: ${summary.next}`, lines.length);
  } catch (error) {
    console.error("The AI could not write a summary:", error);
    return { error: "The summary isn't available right now. Please read the conversation." };
  }
  refresh();
  return {};
}

export type Draft = { id: string; text: string; note: string } | { error: string };

export async function writeDraft(ticketId: string): Promise<Draft> {
  const { company, person, membership } = await requireMember(STAFF_ROLES);
  try {
    const supabase = await createClient();
    const [{ subject, lines }, articles] = await Promise.all([
      loadConversation(company.id, ticketId),
      // Only articles that customers may read: a draft must never quote a staff-only one.
      supabase.from("articles").select("title, body").eq("company_id", company.id).eq("is_public", true).order("title").limit(50)
        .overrideTypes<{ title: string; body: string }[]>(),
    ]);
    const draft = await runAI("draft", company.id, () =>
      draftReply({
        company: company.name,
        agent: membership.full_name,
        subject,
        lines: lines.filter((line) => line.from !== "staff note"), // the customer must never read these
        articles: articles.data ?? [],
      }));
    const id = await saveDraft(ticketId, person.id);
    const source = draft.article ? `Based on the article "${draft.article}".` : "No article answers this.";
    return { id, text: draft.reply, note: `${source} ${draft.check}` };
  } catch (error) {
    console.error("The AI could not write a draft:", error);
    return { error: "A draft isn't available right now. Please write the reply yourself." };
  }
}

export type Translation = { language: string; english: string } | { error: string };

// Translates one customer message for staff. It is shown under the message and
// not saved, like a dictionary next to the page.
export async function translateMessage(messageId: string): Promise<Translation> {
  const { company } = await requireMember(STAFF_ROLES);
  try {
    // Loaded as this staff member, with the company: the database returns
    // nothing if they may not see it.
    const supabase = await createClient();
    const { data: message } = await supabase.from("messages").select("body")
      .eq("company_id", company.id).eq("id", messageId).eq("from_staff", false).maybeSingle<{ body: string }>();
    if (!message) throw new Error("Message not found");
    return await runAI("translate", company.id, () => translate(message.body));
  } catch (error) {
    console.error("The AI could not translate a message:", error);
    return { error: "A translation isn't available right now." };
  }
}
