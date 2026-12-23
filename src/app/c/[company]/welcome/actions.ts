"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getCompany, getMembership, getPerson, homeOf } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

async function join(action: "accept_invitation" | "join_as_customer"): Promise<FormState> {
  const [company, person] = await Promise.all([getCompany(), getPerson()]);
  if (!company || !person) redirect("/login");

  const supabase = await createClient();
  const { error } = await supabase.rpc(action, { p_company_id: company.id, p_full_name: person.name });
  if (error) return { error: "That didn't work. Refresh the page and try again." };

  // Joining again doesn't bring back someone whose access was switched off.
  const membership = await getMembership();
  if (!membership) return { error: `Your access is switched off. Please contact ${company.name}.` };
  redirect(membership.role === "customer" ? "/desk/chat" : homeOf(membership.role));
}

export async function acceptInvitation() {
  return join("accept_invitation");
}

export async function joinAsCustomer() {
  return join("join_as_customer");
}
