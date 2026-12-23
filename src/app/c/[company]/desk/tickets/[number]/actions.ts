"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import type { FormState } from "@/components/action-form";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { emailCustomer, emailSolved } from "@/lib/email";
import { readField, readUploads } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

// The database functions check again that this person may touch this ticket.

// Rule 5 in AGENTS.md: an id from the browser must belong to this company's
// address. Someone can be staff of two companies. Customers may only read their
// tickets through my_tickets(). Returns the id, or nothing.
async function checkTicketId(companyId: string, value: FormDataEntryValue | null, isCustomer: boolean): Promise<string | null> {
  const id = String(value ?? "");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = isCustomer
    ? await supabase.rpc("my_tickets", { p_company_id: companyId }).select("id").eq("id", id).maybeSingle()
    : await supabase.from("tickets").select("id").eq("company_id", companyId).eq("id", id).maybeSingle();
  return data ? id : null;
}

export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const { company, membership } = await requireMember();
  const ticketId = await checkTicketId(company.id, form.get("ticket_id"), membership.role === "customer");
  if (!ticketId) return { error: "Your message could not be sent. Refresh the page and try again." };
  const isInternal = form.get("is_internal") === "on";
  const body = readField(form, "body");
  if (!body || body.length > 5000) return { error: "Write a message, up to 5,000 characters." };

  const files = readUploads(form);
  if (!files) return { error: "A file could not be attached. Please choose it again." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_message", {
    p_ticket_id: ticketId,
    p_body: body,
    p_is_internal: isInternal,
    p_files: files,
  });
  if (error?.code === "54000") return { error: "You have sent many messages in the last hour. Please wait a little." };
  if (error) return { error: "Your message could not be sent. Refresh the page and try again." };

  // If this started as an AI draft, remember whether the agent changed it.
  const draftId = form.get("draft_id");
  if (draftId && !isInternal) {
    const isSame = readField(form, "draft_text") === body;
    await supabase.rpc("finish_draft", { p_draft_id: String(draftId), p_outcome: isSame ? "unchanged" : "edited" });
  }

  // Afterwards, so that nobody waits for the email.
  if (membership.role !== "customer" && !isInternal) after(() => emailCustomer(company, ticketId));

  refresh();
  return {};
}

export async function rateTicket(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["customer"]);
  const ticketId = await checkTicketId(company.id, form.get("ticket_id"), true);
  if (!ticketId) return { error: "Your rating could not be saved. Please try again." };
  const stars = Number(form.get("stars"));
  const comment = readField(form, "comment");
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: "Choose a rating from 1 to 5." };
  if (comment.length > 1000) return { error: "Write up to 1,000 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rate_ticket", {
    p_ticket_id: ticketId,
    p_stars: stars,
    p_comment: comment,
  });
  if (error) return { error: "Your rating could not be saved. Please try again." };

  refresh();
  return {};
}

export async function changeStatus(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(STAFF_ROLES);
  const ticketId = await checkTicketId(company.id, form.get("ticket_id"), false);
  if (!ticketId) return { error: "The status could not be changed." };
  const status = String(form.get("status"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_ticket_status", { p_ticket_id: ticketId, p_status: status });
  if (error) return { error: "The status could not be changed." };

  // Tell the customer, so that they come back and rate the service.
  if (status === "solved") after(() => emailSolved(company, ticketId));

  refresh();
  return {};
}

export async function changeDetails(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(STAFF_ROLES);
  const ticketId = await checkTicketId(company.id, form.get("ticket_id"), false);
  if (!ticketId) return { error: "The change could not be saved." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_ticket_details", {
    p_ticket_id: ticketId,
    p_category_id: String(form.get("category_id")) || null,
    p_priority: String(form.get("priority")),
  });
  if (error) return { error: "The change could not be saved." };

  refresh();
  return {};
}

export async function assignTicket(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(STAFF_ROLES);
  const ticketId = await checkTicketId(company.id, form.get("ticket_id"), false);
  if (!ticketId) return { error: "The ticket could not be assigned. Someone may have taken it already." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_ticket", {
    p_ticket_id: ticketId,
    p_user_id: String(form.get("user_id")) || null,
  });
  if (error) return { error: "The ticket could not be assigned. Someone may have taken it already." };

  refresh();
  return {};
}
