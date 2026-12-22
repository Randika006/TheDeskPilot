"use server";

import { redirect } from "next/navigation";
import { getRootDomain, isValidCompanySlug } from "@/lib/company-address";

// Sends a visitor from the main website to their company's own address.
export async function openCompany(formData: FormData) {
  const slug = String(formData.get("company") ?? "").trim().toLowerCase();
  if (!isValidCompanySlug(slug)) redirect("/?error=address");

  const root = getRootDomain();
  const protocol = root.startsWith("localhost") ? "http" : "https";
  redirect(`${protocol}://${slug}.${root}/`);
}
