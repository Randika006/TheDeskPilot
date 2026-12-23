import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { NewPassword } from "@/components/auth-pages";
import { Field, linkStyle, PageHeader, Panel } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { changeName, changePassword, choosePassword } from "./actions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: PageProps<"/c/[company]/desk/account">) {
  const { company, person, membership } = await requireMember();
  const supabase = await createClient();
  const { data: hasPassword, error } = await supabase.rpc("has_password");
  if (error) throw new Error(`Could not check your password: ${error.message}`);

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="My account" intro={`You are logged in as ${person.email}.`} />
      <Panel title="Your name" intro={`This is the name people see at ${company.name}. Messages you already sent keep the old name.`}>
        <ActionForm action={changeName} button="Save name">
          <Field label="Name" name="full_name" autoComplete="name" maxLength={80} defaultValue={membership.full_name} />
        </ActionForm>
      </Panel>
      {hasPassword ? (
        <Panel title="Your password" intro="It is the same for every company on DeskPilot. Your other devices will be logged out.">
          <ActionForm action={changePassword} button="Change password">
            <Field label="Current password" name="current" type="password" autoComplete="current-password" />
            <NewPassword label="New password" />
          </ActionForm>
          <p className="text-sm text-muted">
            Forgot it? <Link href="/forgot-password" className={linkStyle}>Choose a new one by email</Link>
          </p>
          {(await searchParams).password === "saved" && (
            <p role="status" className="text-brand">Your password is saved. You can log in with it, or with a code.</p>
          )}
        </Panel>
      ) : (
        <Panel title="Choose a password" intro="You log in with a code from your email. If you also choose a password, you can log in with either. It works for every company on DeskPilot.">
          <ActionForm action={choosePassword} button="Save password">
            <NewPassword label="Password" />
          </ActionForm>
        </Panel>
      )}
    </div>
  );
}
