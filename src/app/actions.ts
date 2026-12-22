"use server";

import { redirect } from "next/navigation";
import { isValidCompanySlug, siteUrl } from "@/lib/company-address";

// Sends a visitor from the main website to their company's own address.
export async function openCompany(formData: FormData) {
  const slug = String(formData.get("company") ?? "").trim().toLowerCase();
  if (!isValidCompanySlug(slug)) redirect("/?error=address");

  redirect(siteUrl("/", slug));
}
