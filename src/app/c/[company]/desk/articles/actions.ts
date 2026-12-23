"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember } from "@/lib/access";
import { readField } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function saveArticle(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const id = String(form.get("id") ?? "");
  const title = readField(form, "title");
  const body = readField(form, "body");
  const is_public = form.get("is_public") === "on";
  if (title.length < 3 || title.length > 120) return { error: "Use a title with 3 to 120 characters." };
  if (body.length < 10 || body.length > 4000) return { error: "Write an answer with 10 to 4,000 characters." };

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("articles").update({ title, body, is_public }).eq("id", id).eq("company_id", company.id).select("id")
    : await supabase.from("articles").insert({ company_id: company.id, title, body, is_public }).select("id");
  // Nothing changed if it was deleted in another tab.
  if (error || data.length === 0) return { error: "The article could not be saved. It may have been deleted." };

  refresh();
  return { message: "Saved." };
}

export async function deleteArticle(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("articles").delete().eq("id", String(form.get("id"))).eq("company_id", company.id).select("id");
  if (error || data.length === 0) return { error: "The article could not be deleted. It may be gone already." };

  refresh();
  return {};
}
