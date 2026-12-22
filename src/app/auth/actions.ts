"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getCompany } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";

// Sign-up and login, shared by the main site and every company's own site.

const read = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const fullName = read(form, "full_name");
  const password = String(form.get("password") ?? "");
  if (!fullName || fullName.length > 80) return { error: "Enter your name, up to 80 characters." };
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };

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

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // this browser only
  redirect("/");
}
