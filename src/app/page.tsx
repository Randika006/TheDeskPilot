import Link from "next/link";
import { linkStyle, primaryButton } from "@/components/ui";
import { getRootDomain } from "@/lib/company-address";
import { openCompany } from "./actions";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const hasError = (await searchParams).error === "address";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-6 py-16">
      <p className="text-lg font-semibold text-teal-800">DeskPilot</p>
      <div className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Every customer problem, tracked until it is solved.
        </h1>
        <p className="max-w-prose text-lg text-slate-600">
          Each company gets its own support desk, where customers report
          problems and follow the progress of every ticket.
        </p>
        <div className="flex flex-wrap items-center gap-6 pt-2">
          <Link href="/signup" className={primaryButton}>Set up your company</Link>
          <Link href="/login" className={linkStyle}>Log in</Link>
        </div>
      </div>

      <form action={openCompany} className="space-y-2">
        <label htmlFor="company" className="block font-medium">
          Looking for a company&apos;s support desk?
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center rounded-lg border border-slate-400 bg-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700">
            <input
              id="company"
              name="company"
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder="company"
              aria-invalid={hasError}
              aria-describedby={hasError ? "company-error" : undefined}
              className="min-w-0 flex-1 px-4 py-3 outline-none"
            />
            <span className="pr-4 text-slate-600">.{getRootDomain()}</span>
          </div>
          <button className="rounded-lg border border-slate-400 bg-white px-6 py-3 font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
            Open desk
          </button>
        </div>
        {hasError && (
          <p id="company-error" role="alert" className="text-red-700">
            That address isn&apos;t valid. Use 3 to 40 letters, numbers or dashes.
          </p>
        )}
      </form>
    </main>
  );
}
