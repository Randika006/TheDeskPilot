"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getPerson } from "@/lib/access";
import { isValidCompanySlug, siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";

export async function createCompany(_: FormState, form: FormData): Promise<FormState> {
  const person = await getPerson();
  if (!person) redirect("/login");

  const name = String(form.get("name") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  if (name.length < 2 || name.length > 80) return { error: "Enter a company name with 2 to 80 characters." };
  if (!isValidCompanySlug(slug)) {
    return { error: "That web address can't be used. Use 3 to 40 letters, numbers or dashes. A few names, such as admin and help, are reserved." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_company", { p_name: name, p_slug: slug, p_full_name: person.name });
  if (error?.code === "54000") return { error: "You have created several companies today. Please try again tomorrow." };
  if (error?.code === "23505") return { error: "That web address is already taken. Try another one." };
  if (error) return { error: "The company could not be created. Please try again." };

  redirect(siteUrl("/login?from=new", slug));
}
