import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResetPasswordPage } from "@/components/auth-pages";
import { getCompany } from "@/lib/access";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function Page() {
  const company = await getCompany();
  if (!company) notFound();
  return <ResetPasswordPage brand={company.name} />;
}
