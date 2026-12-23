"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getCompany, homeOf, type Role } from "@/lib/access";
import { getVisitorIp, siteUrl } from "@/lib/company-address";
import { findPasswordProblem, isEmail, safeNext, toName } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

// Sign-up and login, shared by the main site and every company's own site.

const read = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

const BAD_EMAIL = "Enter a valid email address, such as name@example.com.";
const TOO_MANY = "You have tried many times. Please wait an hour and try again.";
const BUSY = "We are sending many emails right now. Please try again in a few minutes.";
// Supabase refuses a new password until an account that has an authenticator
// app has given its code (tested on deskpilot-dev). The full address, because
// the page exists only on the main site.
export const needsAppCode = async () =>
  `This account uses an authenticator app. Open ${siteUrl("/platform/code")}, enter your code, then try again.`;

// Counts this request and says whether the visitor may make it. Every request
// reaches Supabase from our server, so Supabase's own limits can't tell visitors
// apart. If the check itself fails, we let the request through: Supabase's
// limits still apply, and people aren't locked out by a hiccup.
async function isAllowed(email: string, kind: "code" | "signup" | "reset" | "login" | "check"): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("allow_auth_request", {
    p_email: email, p_ip: getVisitorIp(await headers()), p_kind: kind,
  });
  if (error) console.error("Could not check the login limit:", error.message);
  return error ? true : data === true;
}

// After logging in: the page they wanted, or their first page. On a company's
// site, /desk/overview sends agents and customers on to /desk.
async function firstPage(form?: FormData): Promise<string> {
  if (!(await getCompany())) return "/companies";
  return safeNext(form?.get("next")) ?? "/desk/overview";
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const fullName = read(form, "full_name");
  const email = read(form, "email");
  const password = String(form.get("password") ?? "");
  if (!fullName || fullName.length > 80) return { error: "Enter your name, up to 80 characters." };
  if (!isEmail(email)) return { error: BAD_EMAIL };
  const problem = findPasswordProblem(password);
  if (problem) return { error: problem };
  if (!(await isAllowed(email, "signup"))) return { error: TOO_MANY };

  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: siteUrl("/auth/confirm", company?.slug), // brings them back to this same site
    },
  });
  if (error?.code === "weak_password") return { error: "Choose a stronger password: longer, with letters and numbers." };
  if (error?.code === "over_email_send_rate_limit") return { error: BUSY };
  if (error) {
    console.error("Could not create an account:", error.message);
    return { error: "The account could not be created. Please try again later." };
  }

  return { message: "Check your email and open the link to confirm your account." };
}

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  const email = read(form, "email");
  if (!isEmail(email)) return { error: BAD_EMAIL };
  if (!(await isAllowed(email, "login"))) return { error: TOO_MANY };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error?.code === "email_not_confirmed") return { error: "Open the link in your email first, then log in." };
  if (error?.code === "invalid_credentials") return { error: "The email or password is wrong." };
  if (error) {
    console.error("Could not log in:", error.message);
    return { error: "Logging in didn't work. Please try again later." };
  }

  redirect(await firstPage(form));
}

// The first step without a password: sends a code by email. Someone new gets an
// account at the same time. The answer is the same for everybody, so nobody can
// find out who has an account here.
export async function sendCode(_: FormState, form: FormData): Promise<FormState> {
  const fullName = read(form, "full_name");
  const email = read(form, "email");
  if (!fullName || fullName.length > 80) return { error: "Enter your name, up to 80 characters." };
  if (!isEmail(email)) return { error: BAD_EMAIL };
  if (!(await isAllowed(email, "code"))) return { error: TOO_MANY };

  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { data: { full_name: fullName }, emailRedirectTo: siteUrl("/auth/confirm", company?.slug) },
  });
  if (error?.code === "over_email_send_rate_limit") return { error: "Please wait a minute before you ask for another code." };
  if (error) {
    console.error("Could not send a code:", error.message);
    return { error: "The code could not be sent. Please try again later." };
  }
  return {};
}

// The second step: the right code logs the person in, and makes them a customer
// of this company if they don't belong to it yet.
export async function checkCode(_: FormState, form: FormData): Promise<FormState> {
  const company = await getCompany();
  if (!company) return { error: "Open the chat from the company's own address." };
  const email = read(form, "email");
  const code = read(form, "code").replaceAll(" ", "");
  if (!isEmail(email)) return { error: BAD_EMAIL };
  if (!/^\d{6,10}$/.test(code)) return { error: "Type the code from the email. It has only digits." };
  if (!(await isAllowed(email, "check"))) return { error: TOO_MANY };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error || !data.user) return { error: "That code is wrong or too old. Check it, or ask for a new one." };

  // Someone who was invited to the staff decides on the welcome page.
  const { data: invitedRole } = await supabase.rpc("my_invitation", { p_company_id: company.id });
  if (invitedRole) redirect("/welcome");

  // Someone new joins as a customer, with the name they just typed. Someone who
  // already belongs here keeps their role, and a blocked person stays blocked.
  const { error: joinError } = await supabase.rpc("join_as_customer", {
    p_company_id: company.id, p_full_name: toName(read(form, "full_name"), data.user.user_metadata?.full_name, email),
  });
  if (joinError) return { error: "That didn't work. Please try again." };
  const { data: membership } = await supabase
    .from("memberships").select("role")
    .eq("company_id", company.id).eq("user_id", data.user.id).eq("is_active", true)
    .maybeSingle<{ role: Role }>();
  if (!membership) return { error: `Your access is switched off. Please contact ${company.name}.` };

  redirect(safeNext(form.get("next")) ?? (membership.role === "customer" ? "/desk/chat" : homeOf(membership.role)));
}

// Sends a link that lets someone choose a new password.
export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const email = read(form, "email");
  if (!isEmail(email)) return { error: BAD_EMAIL };
  if (!(await isAllowed(email, "reset"))) return { error: TOO_MANY };

  const company = await getCompany();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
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
  if (error?.code === "insufficient_aal") return { error: await needsAppCode() };
  if (error?.code === "weak_password") return { error: "Choose a stronger password: longer, with letters and numbers." };
  if (error) return { error: "The password could not be changed. Ask for a new link and try again." };

  // Somebody else may know the old password, so log out every other device.
  await supabase.auth.signOut({ scope: "others" });
  cookieStore.delete("may_reset");
  redirect(await firstPage());
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // this browser only
  redirect("/");
}
