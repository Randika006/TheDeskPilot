import type { Metadata } from "next";
import { EMAIL_NOTICE, LogInPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  return <LogInPage notice={(await searchParams).from === "email" ? EMAIL_NOTICE : undefined} />;
}
