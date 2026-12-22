import { notFound } from "next/navigation";
import { SignUpPage } from "@/components/auth-pages";
import { getCompany } from "@/lib/access";

export default async function Page() {
  const company = await getCompany();
  if (!company) notFound();
  return (
    <SignUpPage
      brand={company.name}
      title="Create your account"
      intro="If you were invited to join the team, use the email address that was invited."
    />
  );
}
