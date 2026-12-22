import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForgotPasswordPage } from "@/components/auth-pages";
import { getCompany } from "@/lib/access";

export const metadata: Metadata = { title: "Forgot your password?" };

export default async function Page() {
  const company = await getCompany();
  if (!company) notFound();
  return <ForgotPasswordPage brand={company.name} />;
}
