"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

export async function setCustomerAccess(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ is_active: form.get("is_active") === "true" })
    .eq("id", String(form.get("id")))
    .eq("company_id", company.id)
    .eq("role", "customer") // the Team page is for the staff
    .select("id");
  if (error || data.length === 0) return { error: "The change could not be saved." };

  refresh();
  return { message: form.get("is_active") === "true" ? "Unblocked." : "Blocked." };
}
