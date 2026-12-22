import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/ui";
import { getCompany, getMembership, getPerson, ROLE_NAMES, type Role } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { acceptInvitation, joinAsCustomer } from "./actions";

// Shown to someone who is signed in but doesn't belong to this company yet.
export default async function WelcomePage() {
  const [company, person, membership] = await Promise.all([getCompany(), getPerson(), getMembership()]);
  if (!company) notFound();
  if (!person) redirect("/login");
  if (membership) redirect("/desk");

  const supabase = await createClient();
  const { data: invitedRole } = await supabase.rpc("my_invitation", { p_company_id: company.id });

  return invitedRole ? (
    <FormPage brand={company.name} title="You're invited to the team" intro={`You will join as: ${ROLE_NAMES[invitedRole as Role]}.`}>
      <ActionForm action={acceptInvitation} button="Join the team" />
    </FormPage>
  ) : (
    <FormPage
      brand={company.name}
      title={`Welcome, ${person.name}`}
      intro={`Continue as a customer of ${company.name}. If you work here, ask your admin to invite ${person.email}.`}
    >
      <ActionForm action={joinAsCustomer} button="Continue as a customer" />
    </FormPage>
  );
}
