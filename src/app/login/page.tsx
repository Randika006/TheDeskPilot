import type { Metadata } from "next";
import { EMAIL_NOTICE, LogInPage } from "@/components/auth-pages";
import { safeNext } from "@/lib/form";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  // next brings a superadmin back to the panel after logging in.
  return <LogInPage notice={params.from === "email" ? EMAIL_NOTICE : undefined} next={safeNext(params.next)} />;
}
