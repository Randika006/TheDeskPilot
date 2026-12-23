import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { NewPassword } from "@/components/auth-pages";
import { Field, linkStyle, PageHeader, Panel } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { changeName, changePassword } from "./actions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const { company, person, membership } = await requireMember();

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="My account" intro={`You are logged in as ${person.email}.`} />
      <Panel title="Your name" intro={`This is the name people see at ${company.name}. Messages you already sent keep the old name.`}>
        <ActionForm action={changeName} button="Save name">
          <Field label="Name" name="full_name" autoComplete="name" maxLength={80} defaultValue={membership.full_name} />
        </ActionForm>
      </Panel>
      <Panel title="Your password" intro="It is the same for every company on DeskPilot. Your other devices will be logged out.">
        <ActionForm action={changePassword} button="Change password">
          <Field label="Current password" name="current" type="password" autoComplete="current-password" />
          <NewPassword label="New password" />
        </ActionForm>
        <p className="text-sm text-muted">
          Do you log in with a code, or did you forget it? <Link href="/forgot-password" className={linkStyle}>Choose a password by email</Link>
        </p>
      </Panel>
    </div>
  );
}
