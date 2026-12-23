"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { PRIORITIES, type Priority } from "@/lib/tickets";

export async function renameCompany(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const name = String(form.get("company_name") ?? "").trim();
  if (name.length < 2 || name.length > 80) return { error: "Enter a company name with 2 to 80 characters." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update({ name }).eq("id", company.id).select("id");
  if (error || data.length === 0) return { error: "The name could not be saved." };

  refresh();
  return { message: "Saved." };
}

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const name = String(form.get("name") ?? "").trim();
  const priority = String(form.get("priority")) as Priority;
  if (name.length < 2 || name.length > 60) return { error: "Use a name with 2 to 60 characters." };
  if (!PRIORITIES.includes(priority)) return { error: "Choose the urgency." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_category", {
    p_company_id: company.id,
    p_category_id: String(form.get("id") ?? "") || null,
    p_name: name,
    p_priority: priority,
    p_is_active: form.get("is_active") === "on",
    p_agent_ids: form.getAll("agents").map(String),
  });
  if (error?.code === "23505") return { error: "There is already a category with that name." };
  if (error) return { error: "The category could not be saved." };

  refresh();
  return { message: "Saved." };
}

export async function saveReplyRules(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const minutes = Object.fromEntries(PRIORITIES.map((priority) => [`p_${priority}`, Number(form.get(priority))]));
  if (Object.values(minutes).some((value) => !Number.isInteger(value) || value < 1 || value > 43200)) {
    return { error: "Use whole minutes, from 1 to 43,200 (30 days)." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_reply_rules", { p_company_id: company.id, ...minutes });
  if (error) return { error: "The reply times could not be saved." };

  refresh();
  return { message: "Saved." };
}
