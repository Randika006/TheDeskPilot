"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireMember, STAFF_ROLES, type Role } from "@/lib/access";
import { emailInvitation } from "@/lib/email";
import { isEmail } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

// Only admins get past requireMember(["admin"]). If this check were ever
// forgotten, the database rules would still refuse the change.

export async function inviteStaff(_: FormState, form: FormData): Promise<FormState> {
  const { company, person } = await requireMember(["admin"]);
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role")) as Role;
  if (!isEmail(email)) return { error: "Enter a valid email address, such as name@example.com." };
  if (!STAFF_ROLES.includes(role)) return { error: "Choose a role." };

  const supabase = await createClient();
  const { data: invitation, error } = await supabase
    .from("invitations")
    .insert({ company_id: company.id, email, role, invited_by: person.id })
    .select("id").single<{ id: string }>();
  if (error?.code === "23505") return { error: "That person already has an open invitation." };
  if (error?.code === "DP001") return { error: "That person is already on the team. Change their role or access in the list above." };
  if (error) return { error: "Check the email address and try again." };

  const isSent = await emailInvitation(company, { id: invitation.id, email, role });
  refresh();
  return {
    message: isSent
      ? `We have emailed the invitation to ${email}.`
      : `Invitation saved, but no email was sent. Send ${email} the link below.`,
  };
}

export async function cancelInvitation(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .delete()
    .eq("id", String(form.get("id")))
    .eq("company_id", company.id)
    .select("id");
  if (error || data.length === 0) return { error: "The invitation could not be cancelled. It may have been accepted already." };

  refresh();
  return {};
}

export async function updateMember(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ role: String(form.get("role")), is_active: form.get("is_active") === "on" })
    .eq("id", String(form.get("id")))
    .eq("company_id", company.id)
    .select("id");
  if (error?.code === "23514") return { error: "A company must have at least one admin." };
  if (error || data.length === 0) return { error: "The change could not be saved." };

  refresh();
  return { message: "Saved." };
}
