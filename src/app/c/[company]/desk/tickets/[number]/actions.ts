"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import type { FormState } from "@/components/action-form";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { emailCustomer } from "@/lib/email";
import { readField, readUploads } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

// The database functions check again that this person may touch this ticket.

export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const { company, membership } = await requireMember();
  const ticketId = String(form.get("ticket_id"));
  const isInternal = form.get("is_internal") === "on";
  const body = readField(form, "body");
  if (!body || body.length > 5000) return { error: "Write a message, up to 5,000 characters." };

  const files = readUploads(form);
  if (!files) return { error: "A file could not be attached. Please choose it again." };

  const supabase = await createClient();
  // The ticket must belong to this company. Someone can be staff of two companies,
  // and the email to the customer carries this company's name.
  // Customers may only read their tickets through my_tickets().
  const { data: ticket } = membership.role === "customer"
    ? await supabase.rpc("my_tickets", { p_company_id: company.id }).select("id").eq("id", ticketId).maybeSingle()
    : await supabase.from("tickets").select("id").eq("company_id", company.id).eq("id", ticketId).maybeSingle();
  if (!ticket) return { error: "Your message could not be sent. Refresh the page and try again." };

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
  await requireMember(["customer"]);
  const stars = Number(form.get("stars"));
  const comment = readField(form, "comment");
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: "Choose a rating from 1 to 5." };
  if (comment.length > 1000) return { error: "Write up to 1,000 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rate_ticket", {
    p_ticket_id: String(form.get("ticket_id")),
    p_stars: stars,
    p_comment: comment,
  });
  if (error) return { error: "Your rating could not be saved. Please try again." };

  refresh();
  return {};
}

export async function changeStatus(_: FormState, form: FormData): Promise<FormState> {
  await requireMember(STAFF_ROLES);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_ticket_status", {
    p_ticket_id: String(form.get("ticket_id")),
    p_status: String(form.get("status")),
  });
  if (error) return { error: "The status could not be changed." };

  refresh();
  return {};
}

export async function changeDetails(_: FormState, form: FormData): Promise<FormState> {
  await requireMember(STAFF_ROLES);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_ticket_details", {
    p_ticket_id: String(form.get("ticket_id")),
    p_category_id: String(form.get("category_id")) || null,
    p_priority: String(form.get("priority")),
  });
  if (error) return { error: "The change could not be saved." };

  refresh();
  return {};
}

export async function assignTicket(_: FormState, form: FormData): Promise<FormState> {
  await requireMember(STAFF_ROLES);
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_ticket", {
    p_ticket_id: String(form.get("ticket_id")),
    p_user_id: String(form.get("user_id")) || null,
  });
  if (error) return { error: "The ticket could not be assigned. Someone may have taken it already." };

  refresh();
  return {};
}
