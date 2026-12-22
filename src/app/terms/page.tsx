import type { Metadata } from "next";
import { TextPage } from "@/components/site";

export const metadata: Metadata = { title: "Terms", description: "The simple rules for using DeskPilot." };

export default function TermsPage() {
  return (
    <TextPage
      title="Terms"
      updated="23 December 2026"
      intro="The rules for using DeskPilot, in plain words."
      sections={[
        { title: "What this is", text: <p>DeskPilot is a student project, free to try. It isn&apos;t a commercial service, and it can change, stop or lose data at any time. Don&apos;t run a real business on it.</p> },
        {
          title: "What we ask of you",
          text: (
            <ul>
              <li>Use only information that you are allowed to share. Made-up data is best.</li>
              <li>Don&apos;t use DeskPilot to send spam, to insult people or to break the law.</li>
              <li>Don&apos;t try to read other people&apos;s data or to overload the site. If you find a security problem, please tell us.</li>
              <li>Open a support desk only in the name of a company that you may speak for, or that you made up.</li>
            </ul>
          ),
        },
        { title: "The AI can be wrong", text: <p>AI notes and drafts are suggestions. The staff of each company decide what they send, and are responsible for it.</p> },
        { title: "Closing an account", text: <p>We may switch off an account that breaks these rules.</p> },
      ]}
    />
  );
}
