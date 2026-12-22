import type { Metadata } from "next";
import { LogInPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  const fromEmail = (await searchParams).from === "email";
  return <LogInPage notice={fromEmail ? "Please log in to continue. If you wanted a new password, ask for the link again and open it in this same browser." : undefined} />;
}
