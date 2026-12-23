"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getCompany } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { findPasswordProblem } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

// Sign-up and login, shared by the main site and every company's own site.

const read = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// On a company's site, /desk/overview sends agents and customers on to /desk.
const getFirstPage = async () => ((await getCompany()) ? "/desk/overview" : "/companies");

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const fullName = read(form, "full_name");
  const password = String(form.get("password") ?? "");
  if (!fullName || fullName.length > 80) return { error: "Enter your name, up to 80 characters." };
  const problem = findPasswordProblem(password);
  if (problem) return { error: problem };

  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: read(form, "email"),
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: siteUrl("/auth/confirm", company?.slug), // brings them back to this same site
    },
  });
  if (error) return { error: error.message };

  return { message: "Check your email and open the link to confirm your account." };
}

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: read(form, "email"),
    password: String(form.get("password") ?? ""),
  });
  if (error?.code === "email_not_confirmed") return { error: "Open the link in your email first, then log in." };
  if (error?.code === "invalid_credentials") return { error: "The email or password is wrong." };
  if (error) return { error: error.message };

  redirect(await getFirstPage());
}

// The first step without a password: sends a code by email. Someone new gets an
// account at the same time. The answer is the same for everybody, so nobody can
// find out who has an account here.
export async function sendCode(_: FormState, form: FormData): Promise<FormState> {
  const fullName = read(form, "full_name");
  if (!fullName || fullName.length > 80) return { error: "Enter your name, up to 80 characters." };

  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: read(form, "email"),
    options: { data: { full_name: fullName }, emailRedirectTo: siteUrl("/auth/confirm", company?.slug) },
  });
  if (error?.code === "over_email_send_rate_limit") return { error: "Please wait a minute before you ask for another code." };
  if (error) {
    console.error("Could not send a code:", error.message);
    return { error: "The code could not be sent. Check the email address, or try again later." };
  }
  return {};
}

// The second step: the right code logs the person in, and makes them a customer
// of this company if they don't belong to it yet.
export async function checkCode(_: FormState, form: FormData): Promise<FormState> {
  const company = await getCompany();
  if (!company) return { error: "Open the chat from the company's own address." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: read(form, "email"), token: read(form, "code").replaceAll(" ", ""), type: "email",
  });
  if (error || !data.user) return { error: "That code is wrong or too old. Check it, or ask for a new one." };

  // Someone who was invited to the staff decides on the welcome page.
  const { data: invitedRole } = await supabase.rpc("my_invitation", { p_company_id: company.id });
  if (invitedRole) redirect("/welcome");

  // Someone who already belongs here keeps their role, and a blocked person stays blocked.
  const name = String(data.user.user_metadata?.full_name || read(form, "full_name")).slice(0, 80);
  await supabase.rpc("join_as_customer", { p_company_id: company.id, p_full_name: name });
  redirect("/desk/chat");
}

// Sends a link that lets someone choose a new password.
export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(read(form, "email"), {
    redirectTo: siteUrl("/auth/confirm", company?.slug),
  });
  if (error) console.error("Could not send a password link:", error.message);

  // Always the same answer, so nobody can find out who has an account here.
  return { message: "If there is an account with that email, we have sent it a link. Open it in this same browser." };
}

// Works only after opening that link. See src/app/auth/confirm/route.ts
export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const cookieStore = await cookies();
  if (!cookieStore.has("may_reset")) return { error: "This link is too old. Ask for a new one." };

  const password = String(form.get("password") ?? "");
  const problem = findPasswordProblem(password);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") return { error: "That is already your password. Choose a new one." };
  if (error) return { error: "The password could not be changed. Ask for a new link and try again." };

  // Somebody else may know the old password, so log out every other device.
  await supabase.auth.signOut({ scope: "others" });
  cookieStore.delete("may_reset");
  redirect(await getFirstPage());
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // this browser only
  redirect("/");
}
