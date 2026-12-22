import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field, FormPage, linkStyle, secondaryButton } from "@/components/ui";
import { getPerson } from "@/lib/access";
import { getRootDomain, siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";
import { logOut } from "../auth/actions";
import { createCompany } from "./actions";

export const metadata: Metadata = { title: "Your companies" };

export default async function NewCompanyPage() {
  if (!(await getPerson())) redirect("/login");

  // The database shows only companies that this person belongs to.
  const supabase = await createClient();
  const { data: companies, error } = await supabase
    .from("companies").select("name, slug").order("name").overrideTypes<{ name: string; slug: string }[]>();
  if (error) throw new Error(`Could not load your companies: ${error.message}`);

  return (
    <FormPage brand="DeskPilot" title={companies.length > 0 ? "Your companies" : "Name your company"}>
      {companies.length > 0 && (
        <>
          <ul className="space-y-2">
            {companies.map((company) => (
              <li key={company.slug}><a href={siteUrl("/desk", company.slug)} className={linkStyle}>{company.name}</a></li>
            ))}
          </ul>
          <h2 className="text-xl font-semibold">Create another company</h2>
        </>
      )}
      <p className="text-slate-600">You will be its first admin.</p>
      <ActionForm action={createCompany} button="Create company">
        <Field label="Company name" name="name" autoComplete="organization" minLength={2} maxLength={80} />
        <Field
          label="Web address"
          name="slug"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          hint={`Customers will open this name followed by .${getRootDomain()}. It can't be changed later.`}
        />
      </ActionForm>
      <form action={logOut}><button className={secondaryButton}>Log out</button></form>
    </FormPage>
  );
}
