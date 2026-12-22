import { CirclePlus, Inbox } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { linkStyle, primaryButton, secondaryButton } from "@/components/ui";
import { getCompany, getPerson } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";

// The public front page of one company, for example dialog.thedeskpilot.net.
export default async function CompanyPage() {
  const [company, person] = await Promise.all([getCompany(), getPerson()]);
  if (!company) notFound();

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <span className="font-semibold break-words">{company.name}</span>
          <Link href={person ? "/desk" : "/login"} className={secondaryButton}>{person ? "Open my desk" : "Log in"}</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-10 px-4 py-14 sm:px-6 sm:py-20">
        <div className="space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight text-balance break-words sm:text-5xl">How can we help you?</h1>
          <p className="max-w-prose text-lg text-muted">
            Tell {company.name} about a problem and follow it here until it is solved.
          </p>
          <Link href={person ? "/desk/new" : "/signup"} className={primaryButton}>Report a problem</Link>
          {!person && <p className="text-muted">You need an account, so that only you can see your tickets.</p>}
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          <li className="space-y-2 rounded-xl border border-line bg-white p-6">
            <CirclePlus aria-hidden className="text-brand" />
            <h2 className="text-lg font-semibold">Something is wrong?</h2>
            <p className="text-muted">Describe it in English, Sinhala or Tamil, and add photos if they help.</p>
          </li>
          <li className="space-y-2 rounded-xl border border-line bg-white p-6">
            <Inbox aria-hidden className="text-brand" />
            <h2 className="text-lg font-semibold">Already told us?</h2>
            <p className="text-muted"><Link href="/desk" className={linkStyle}>See your tickets</Link> and when you can expect an answer.</p>
          </li>
        </ul>
      </main>
      <footer className="mx-auto w-full max-w-4xl px-4 py-8 text-sm text-muted sm:px-6">
        Support desk by <a href={siteUrl("/")} className={linkStyle}>DeskPilot</a>. <a href={siteUrl("/privacy")} className={linkStyle}>Privacy</a>
      </footer>
    </>
  );
}
