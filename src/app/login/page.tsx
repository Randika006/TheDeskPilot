import type { Metadata } from "next";
import { LogInPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  const fromEmail = (await searchParams).from === "email";
  return <LogInPage brand="DeskPilot" notice={fromEmail ? "Please log in to continue." : undefined} />;
}
