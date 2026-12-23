import { Inbox, MessageCircle } from "lucide-react";
import Link from "next/link";
import { ArticleList, CompanyFrame } from "@/components/company-frame";
import { linkStyle, primaryButton } from "@/components/ui";
import { getPerson } from "@/lib/access";
import { getHelp } from "@/lib/help";

const SHOWN = 5; // articles on this page

// The public front page of one company, for example dialog.thedeskpilot.net.
export default async function CompanyPage() {
  const [{ company, articles }, person] = await Promise.all([getHelp(), getPerson()]);

  return (
    <CompanyFrame name={company.name}>
      <div className="space-y-5">
        <h1 className="text-3xl font-semibold tracking-tight text-balance break-words sm:text-5xl">How can we help you?</h1>
        <p className="max-w-prose text-lg text-muted">
          Tell {company.name} about a problem and follow it here until it is solved.
        </p>
        <Link href={person ? "/desk/chat" : "/chat"} className={primaryButton}><MessageCircle aria-hidden className="size-5" /> Chat with us</Link>
        {!person && <p className="text-muted">You only need your email address. There is no password to remember.</p>}
      </div>
      {articles.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Quick answers</h2>
          <ArticleList articles={articles.slice(0, SHOWN)} />
          <p><Link href="/help" className={linkStyle}>Search all help articles</Link></p>
        </section>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        <li className="space-y-2 rounded-xl border border-line bg-white p-6">
          <MessageCircle aria-hidden className="text-brand" />
          <h2 className="text-lg font-semibold">Something is wrong?</h2>
          <p className="text-muted">Describe it in English, Sinhala or Tamil, and add photos if they help.</p>
        </li>
        <li className="space-y-2 rounded-xl border border-line bg-white p-6">
          <Inbox aria-hidden className="text-brand" />
          <h2 className="text-lg font-semibold">Already told us?</h2>
          <p className="text-muted"><Link href="/desk" className={linkStyle}>See your tickets</Link> and when you can expect an answer.</p>
        </li>
      </ul>
    </CompanyFrame>
  );
}
