import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FormPage, linkStyle } from "@/components/ui";
import { getCompany, getMembership, getPerson } from "@/lib/access";
import { safeNext } from "@/lib/form";
import { CodeLogin } from "@/components/code-login";

export const metadata: Metadata = { title: "Chat with us" };

// The door to the chat: a name, an email and a code. No password.
export default async function ChatPage({ searchParams }: PageProps<"/c/[company]/chat">) {
  const [company, person, membership] = await Promise.all([getCompany(), getPerson(), getMembership()]);
  if (!company) notFound();
  const next = safeNext((await searchParams).next);

  // Staff who try their own chat would otherwise land in their inbox.
  if (membership && membership.role !== "customer") {
    return (
      <FormPage brand={company.name} title="This is your customers' chat" intro="You are logged in as staff, so you can't start a chat as a customer here.">
        <p>Customers see a form for their name and email, and then type the code we send them. To try it yourself, open this address in a private window of your browser.</p>
        <p><Link href="/desk" className={linkStyle}>Back to your desk</Link></p>
      </FormPage>
    );
  }
  if (person) redirect(next ?? "/desk/chat");

  return (
    <FormPage brand={company.name} title={`Chat with ${company.name}`} intro="We email you a code, so that only you can read your messages. You don't need a password.">
      <CodeLogin next={next} button="Open the chat" hint="Been here before? Use the same email to see your earlier messages." />
    </FormPage>
  );
}
