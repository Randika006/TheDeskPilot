import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FormPage } from "@/components/ui";
import { getCompany, getPerson } from "@/lib/access";
import { ChatLogin } from "./chat-login";

export const metadata: Metadata = { title: "Chat with us" };

// The door to the chat: a name, an email and a code. No password.
export default async function ChatPage() {
  const [company, person] = await Promise.all([getCompany(), getPerson()]);
  if (!company) notFound();
  if (person) redirect("/desk/chat");

  return (
    <FormPage brand={company.name} title={`Chat with ${company.name}`} intro="We email you a code, so that only you can read your messages. You don't need a password.">
      <ChatLogin />
    </FormPage>
  );
}
