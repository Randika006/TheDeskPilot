import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field, FormPage } from "@/components/ui";
import { getPerson } from "@/lib/access";
import { getRootDomain } from "@/lib/company-address";
import { createCompany } from "./actions";

export default async function NewCompanyPage() {
  if (!(await getPerson())) redirect("/login");

  return (
    <FormPage brand="DeskPilot" title="Name your company" intro="You will be its first admin.">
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
    </FormPage>
  );
}
