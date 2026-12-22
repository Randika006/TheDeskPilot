import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompany } from "@/lib/access";

export async function generateMetadata(): Promise<Metadata> {
  const company = await getCompany();
  return { title: company ? `${company.name} support` : "Not found" };
}

// Wraps every page of a company's space. Unregistered companies show "not found".
export default async function CompanyLayout({ children }: LayoutProps<"/c/[company]">) {
  if (!(await getCompany())) notFound();
  return children;
}
