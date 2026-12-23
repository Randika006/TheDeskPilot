import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormPage, linkStyle } from "@/components/ui";
import { getCompany } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";

export async function generateMetadata(): Promise<Metadata> {
  const company = await getCompany();
  const name = company ? `${company.name} support` : "Not found";
  return { title: { default: name, template: `%s | ${name}` } };
}

// Wraps every page of a company's space. Unregistered companies show
// "not found", and paused ones an explanation.
export default async function CompanyLayout({ children }: LayoutProps<"/c/[company]">) {
  const company = await getCompany();
  if (!company) notFound();
  if (company.is_paused) {
    return (
      <FormPage brand={company.name} title="This support desk is paused" intro={`${company.name} can't receive messages here at the moment. Nothing was deleted.`}>
        <p className="text-muted">If you work here, please contact DeskPilot.</p>
        <p><a href={siteUrl("/")} className={linkStyle}>Go to DeskPilot</a></p>
      </FormPage>
    );
  }
  return children;
}
