"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import type { FormState } from "@/components/action-form";
import { requireMember } from "@/lib/access";
import { triageTicket } from "@/lib/ai/server";
import { makeTitle, readField, readUploads } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function createTicket(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["customer"]);
  const body = readField(form, "body");
  // The chat page has no title field.
  const subject = form.has("subject") ? readField(form, "subject") : makeTitle(body);
  if (subject.length < 3 || subject.length > 150) return { error: "Write a title with 3 to 150 characters." };
  if (!body || body.length > 5000) return { error: "Describe the problem, up to 5,000 characters." };
  const files = readUploads(form);
  if (!files) return { error: "A file could not be attached. Please choose it again." };

  const supabase = await createClient();
  const { data: number, error } = await supabase.rpc("create_ticket", {
    p_company_id: company.id,
    p_subject: subject,
    p_body: body,
    p_category_id: String(form.get("category_id") ?? "") || null,
    p_files: files,
  });
  if (error?.code === "54000") return { error: "You have sent many reports in the last hour. Please wait a little." };
  if (error) return { error: "Your report could not be sent. Please try again." };

  // The AI sorts the ticket after the customer's page has loaded, so nobody
  // waits for it, and the ticket is safe even if the AI is down.
  const { data: ticket } = await supabase
    .rpc("my_tickets", { p_company_id: company.id }).select("id").eq("number", number).maybeSingle<{ id: string }>();
  if (ticket) after(() => triageTicket(ticket.id));

  redirect(`/desk/tickets/${number}`);
}
