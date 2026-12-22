"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember, STAFF_ROLES } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

// An agent goes on a break, or comes back.
export async function setAvailability(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["agent"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_availability", {
    p_company_id: company.id,
    p_is_available: form.get("is_available") === "true",
  });
  if (error) return { error: "That could not be changed. Please try again." };

  refresh();
  return {};
}

export async function markAlertsRead(): Promise<FormState> {
  const { company, person } = await requireMember(STAFF_ROLES);
  const supabase = await createClient();
  const { error } = await supabase
    .from("alerts").update({ read_at: new Date().toISOString() })
    .eq("company_id", company.id).eq("user_id", person.id).is("read_at", null);
  if (error) return { error: "The alerts could not be marked as read." };

  refresh();
  return {};
}
