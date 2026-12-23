import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { CopyBox } from "@/components/copy-box";
import { PageHeader, Panel, primaryButton } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";

export const metadata: Metadata = { title: "Share your chat" };

export default async function SharePage() {
  const { company } = await requireMember(["admin"]);
  const chat = siteUrl("/chat", company.slug);
  const code = `<script src="${siteUrl("/chat-button.js")}" data-company="${company.slug}" async></script>`;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Share your chat" intro="Two ways to let customers reach you. They need only a name and an email address." />
      <Panel title="A link" intro="For your Facebook page, WhatsApp, bills or email signature.">
        <CopyBox label="Link to your chat" text={chat} button="Copy link" />
      </Panel>
      <Panel title="A button on your website" intro={`Paste this line into your website, just before </body>. It shows a "Chat with us" button in the corner.`}>
        <CopyBox label="Code for your website" text={code} button="Copy code" rows={3} />
        <div className="space-y-2">
          <p className="font-medium">This is the button. It opens your chat in a new tab. You are logged in as staff there, so to try it as a customer, open the link in a private window.</p>
          <a href={chat} target="_blank" className={`${primaryButton} rounded-full`}><MessageCircle aria-hidden className="size-5" /> Chat with us</a>
        </div>
        <p className="text-sm text-muted">
          Other words, for example in Sinhala? Add them to the line: <code className="break-all">data-label=&quot;අප හා කතා කරන්න&quot;</code>
        </p>
      </Panel>
    </div>
  );
}
