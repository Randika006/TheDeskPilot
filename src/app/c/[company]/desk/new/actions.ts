"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

export async function createTicket(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["customer"]);
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (subject.length < 3 || subject.length > 150) return { error: "Write a title with 3 to 150 characters." };
  if (!body || body.length > 5000) return { error: "Describe the problem, up to 5,000 characters." };

  const supabase = await createClient();
  const { data: number, error } = await supabase.rpc("create_ticket", {
    p_company_id: company.id,
    p_subject: subject,
    p_body: body,
    p_category_id: String(form.get("category_id") ?? "") || null,
    p_files: JSON.parse(String(form.get("uploaded") ?? "[]")),
  });
  if (error) return { error: "Your report could not be sent. Please try again." };

  redirect(`/desk/tickets/${number}`);
}
