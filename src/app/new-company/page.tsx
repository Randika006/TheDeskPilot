import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FormPage, linkStyle } from "@/components/ui";
import { getPerson } from "@/lib/access";
import { getRootDomain } from "@/lib/company-address";
import { createCompany } from "./actions";
import { CompanyFields } from "./company-fields";

export const metadata: Metadata = { title: "Name your company" };

export default async function NewCompanyPage() {
  if (!(await getPerson())) redirect("/login");

  return (
    <FormPage title="Name your company" intro="This opens a new support desk, and you will be its first admin.">
      <ActionForm action={createCompany} button="Create company">
        <CompanyFields rootDomain={getRootDomain()} />
      </ActionForm>
      <p><Link href="/companies?all=1" className={linkStyle}>Back to your companies</Link></p>
    </FormPage>
  );
}
