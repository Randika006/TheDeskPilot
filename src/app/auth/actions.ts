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

  redirect((await getCompany()) ? "/desk" : "/new-company");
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
  redirect((await getCompany()) ? "/desk" : "/new-company");
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // this browser only
  redirect("/");
}
