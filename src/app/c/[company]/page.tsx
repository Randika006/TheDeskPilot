import Link from "next/link";
import { notFound } from "next/navigation";
import { primaryButton, secondaryButton } from "@/components/ui";
import { getCompany, getPerson } from "@/lib/access";

// The public front page of one company, for example dialog.thedeskpilot.net.
export default async function CompanyPage() {
  const [company, person] = await Promise.all([getCompany(), getPerson()]);
  if (!company) notFound();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight text-balance break-words sm:text-5xl">
        {company.name} support
      </h1>
      <p className="max-w-prose text-lg text-slate-600">
        Tell us about a problem and follow it here until it is solved.
      </p>
      <div className="flex flex-wrap gap-3">
        {person ? (
          <Link href="/desk" className={primaryButton}>Open my desk</Link>
        ) : (
          <>
            <Link href="/signup" className={primaryButton}>Create an account</Link>
            <Link href="/login" className={secondaryButton}>Log in</Link>
          </>
        )}
      </div>
    </main>
  );
}
