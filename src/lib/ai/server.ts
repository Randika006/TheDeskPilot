import { callAsServer as call } from "../server-key.ts";
import { AI_MODEL, type Answer } from "./ask.ts";
import { NO_CATEGORY, sortTicket } from "./triage.ts";

// Connects the AI to the database, through the ai_... functions. They decide
// what the AI may change. See supabase/migrations/..._ai_ratings_reports.sql

type Feature = "triage" | "summary" | "draft" | "translate";

// Runs one AI request: checks the company's limit, measures it and writes it
// down, whether it worked or not.
export async function runAI<T>(feature: Feature, companyId: string, request: () => Promise<Answer<T>>): Promise<T> {
  if (!(await call<boolean>("ai_allowed", { p_company_id: companyId }))) throw new Error("The AI limit for this hour is used up");

  const start = Date.now();
  const log = (inputTokens: number, outputTokens: number, error: string | null) =>
    call("ai_log", {
      p_company_id: companyId, p_feature: feature, p_model: AI_MODEL,
      p_input_tokens: inputTokens, p_output_tokens: outputTokens, p_milliseconds: Date.now() - start, p_error: error,
    });
  try {
    const { answer, inputTokens, outputTokens } = await request();
    await log(inputTokens, outputTokens, null);
    return answer;
  } catch (error) {
    await log(0, 0, String(error));
    throw error;
  }
}

type TicketForAI = { company_id: string; subject: string; body: string; categories: { id: string; name: string }[] };

// Sorts a new ticket after the customer's page has already loaded. If anything
// goes wrong, the ticket keeps the category the customer chose, and we try
// again when a staff member opens it.
export async function triageTicket(ticketId: string): Promise<void> {
  try {
    const ticket = await call<TicketForAI | null>("ai_get_ticket", { p_ticket_id: ticketId });
    if (!ticket) return; // already sorted, or being sorted right now

    const result = await runAI("triage", ticket.company_id, () =>
      sortTicket({ subject: ticket.subject, body: ticket.body, categories: ticket.categories.map((category) => category.name) }));
    await call("ai_save_triage", {
      p_ticket_id: ticketId,
      p_category_id: result.category === NO_CATEGORY
        ? null // keep the category the customer chose
        : ticket.categories.find((category) => category.name === result.category)?.id ?? null,
      p_priority: result.urgency,
      p_mood: result.mood,
      p_language: result.language,
      p_english: result.english,
      p_reason: result.reason,
      p_model: AI_MODEL,
    });
  } catch (error) {
    console.error("The AI could not sort a ticket:", error);
  }
}

export const saveSummary = (ticketId: string, summary: string, messages: number) =>
  call("ai_save_summary", { p_ticket_id: ticketId, p_summary: summary, p_messages: messages });

export const saveDraft = (ticketId: string, userId: string) =>
  call<string>("ai_save_draft", { p_ticket_id: ticketId, p_user_id: userId });
