import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EMAIL_NOTICE, LogInPage } from "@/components/auth-pages";
import { getCompany } from "@/lib/access";
import { safeNext } from "@/lib/form";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/c/[company]/login">) {
  const company = await getCompany();
  if (!company) notFound();
  const params = await searchParams;
  // Compare with the one known value. Looking a word up in an object would also
  // find "__proto__", which crashed this page.
  return <LogInPage brand={company.name} notice={params.from === "email" ? EMAIL_NOTICE : undefined} next={safeNext(params.next)} />;
}
