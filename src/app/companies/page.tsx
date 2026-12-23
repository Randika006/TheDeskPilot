import { ChevronRight, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { logOut } from "@/app/auth/actions";
import { Badge, FormPage, secondaryButton } from "@/components/ui";
import { getPerson, homeOf, ROLE_NAMES, type Role } from "@/lib/access";
import { getRootDomain, siteUrl } from "@/lib/company-address";
import { getPlatformAccess } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your companies" };

type MyCompany = { name: string; slug: string; role: Role; is_paused: boolean };

// The first page after logging in on the main site. With one company there is
// nothing to choose, so people go straight to it. /companies?all=1 always shows
// the list.
export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const person = await getPerson();
  if (!person) redirect("/login");

  const supabase = await createClient();
  const [{ data, error }, access] = await Promise.all([supabase.rpc("my_companies"), getPlatformAccess()]);
  if (error) throw new Error(`Could not load your companies: ${error.message}`);
  const companies = data as MyCompany[];
  const isOwner = access !== "none";

  if (!(await searchParams).all && !isOwner) {
    if (companies.length === 0) redirect("/new-company");
    if (companies.length === 1) redirect(siteUrl(homeOf(companies[0].role), companies[0].slug));
  }

  return (
    <FormPage title={companies.length > 0 ? "Choose a company" : "Your companies"} intro={`You are logged in as ${person.email}.`}>
      <ul className="space-y-3">
        {isOwner && (
          <Choice href="/platform" name="Superadmin panel" about="All companies on DeskPilot"><ShieldCheck aria-hidden className="size-5 text-brand" /></Choice>
        )}
        {companies.map((company) => (
          <Choice
            key={company.slug} href={siteUrl(homeOf(company.role), company.slug)}
            name={company.name} about={`${company.slug}.${getRootDomain()}`}
          >
            {company.is_paused ? <Badge tone="amber">Paused</Badge> : <Badge tone="grey">{ROLE_NAMES[company.role]}</Badge>}
          </Choice>
        ))}
      </ul>
      {companies.length === 0 && <p className="text-muted">You don&apos;t belong to a company yet.</p>}
      <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-6">
        <Link href="/new-company" className={secondaryButton}>Create {companies.length > 0 ? "another" : "a"} company</Link>
        <form action={logOut} method="post"><button className={secondaryButton}>Log out</button></form>
      </div>
    </FormPage>
  );
}

// One big link, because a company can be on another address.
function Choice({ href, name, about, children }: { href: string; name: string; about: string; children: ReactNode }) {
  return (
    <li>
      <a
        href={href}
        className="flex items-center gap-3 rounded-xl border border-line px-4 py-3.5 hover:border-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{name}</span>
          <span className="block text-sm break-all text-muted">{about}</span>
        </span>
        {children}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
      </a>
    </li>
  );
}
