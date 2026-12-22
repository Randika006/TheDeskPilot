import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LogInPage } from "@/components/auth-pages";
import { getCompany } from "@/lib/access";

export const metadata: Metadata = { title: "Log in" };

const NOTICES: Record<string, string> = {
  new: "Your company is ready. Log in here with the same email and password.",
  email: "Please log in to continue. If you wanted a new password, ask for the link again and open it in this same browser.",
};

export default async function Page({ searchParams }: PageProps<"/c/[company]/login">) {
  const company = await getCompany();
  if (!company) notFound();
  return <LogInPage brand={company.name} notice={NOTICES[String((await searchParams).from)]} />;
}
