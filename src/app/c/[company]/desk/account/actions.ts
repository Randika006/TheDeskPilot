"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { needsAppCode } from "@/app/auth/actions";
import { requireMember } from "@/lib/access";
import { findPasswordProblem, readField } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function changeName(_: FormState, form: FormData): Promise<FormState> {
  const { company } = await requireMember();
  const name = readField(form, "full_name");
  if (!name || name.length > 80) return { error: "Enter your name, up to 80 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_name", { p_company_id: company.id, p_full_name: name });
  if (error) return { error: "Your name could not be saved." };

  refresh();
  return { message: "Saved." };
}

// For people who log in with a code and have no password yet. Changing an
// existing password needs the current one, in changePassword below.
export async function choosePassword(_: FormState, form: FormData): Promise<FormState> {
  await requireMember();
  const password = String(form.get("password") ?? "");
  const problem = findPasswordProblem(password);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { data: hasPassword } = await supabase.rpc("has_password");
  if (hasPassword) return { error: "You already have a password. Change it with your current one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "insufficient_aal") return { error: await needsAppCode() };
  if (error?.code === "weak_password") return { error: "Choose a stronger password: longer, with letters and numbers." };
  if (error) return { error: "The password could not be saved. Please try again." };

  // Saving renews the login cookies, and then Next.js redraws the page, which
  // swaps this form for "Change password". The message therefore goes in the address.
  redirect("/desk/account?password=saved");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const { person } = await requireMember();
  const password = String(form.get("password") ?? "");
  const problem = findPasswordProblem(password);
  if (problem) return { error: problem };

  // Someone may have walked up to an open laptop, so ask for the old password.
  // This separate connection only checks it, and keeps no session.
  const check = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await check.auth.signInWithPassword({ email: person.email, password: String(form.get("current") ?? "") });
  if (login.error) return { error: "Your current password is wrong." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") return { error: "That is already your password. Choose a new one." };
  if (error?.code === "insufficient_aal") return { error: await needsAppCode() };
  if (error?.code === "weak_password") return { error: "Choose a stronger password: longer, with letters and numbers." };
  if (error) return { error: "The password could not be changed. Please try again." };

  await supabase.auth.signOut({ scope: "others" });
  return { message: "Your password is changed." };
}
