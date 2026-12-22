import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Field, inputStyle, secondaryButton } from "@/components/ui";
import { requireMember, ROLE_NAMES, STAFF_ROLES, type Role } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { formatDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cancelInvitation, inviteStaff, updateMember } from "./actions";

export const metadata: Metadata = { title: "Team" };

type Member = { id: string; full_name: string; role: Role; is_active: boolean; is_available: boolean };
type Invitation = { id: string; email: string; role: Role; expires_at: string };

export default async function TeamPage() {
  const { company } = await requireMember(["admin"]);
  const supabase = await createClient();
  const [members, invitations] = await Promise.all([
    supabase.from("memberships").select("id, full_name, role, is_active, is_available")
      .eq("company_id", company.id).neq("role", "customer").order("full_name").overrideTypes<Member[]>(),
    supabase.from("invitations").select("id, email, role, expires_at")
      .eq("company_id", company.id).is("accepted_at", null).order("email").overrideTypes<Invitation[]>(),
  ]);
  if (members.error || invitations.error) throw new Error("Could not load the team");

  return (
    <div className="space-y-12">
      <h1 className="text-3xl font-semibold tracking-tight">Team</h1>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">People</h2>
        <ul className="divide-y divide-slate-300 border-y border-slate-300">
          {members.data.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
              <span className="min-w-40 flex-1">
                <span className="font-medium">{member.full_name}</span>
                {member.role === "agent" && !member.is_available && <span className="block text-sm text-slate-600">Away, not getting new tickets</span>}
              </span>
              <ActionForm action={updateMember} button="Save" buttonStyle={secondaryButton} className="flex flex-wrap items-center gap-4">
                <input type="hidden" name="id" value={member.id} />
                <RoleSelect label={`Role of ${member.full_name}`} defaultValue={member.role} />
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="is_active" defaultChecked={member.is_active} className="size-4 accent-teal-800" />
                  Has access
                </label>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-md space-y-4">
        <h2 className="text-xl font-semibold">Invite someone</h2>
        <ActionForm action={inviteStaff} button="Save invitation">
          <Field label="Email" name="email" type="email" autoComplete="off" />
          <div className="space-y-1.5">
            <p className="font-medium">Role</p>
            <RoleSelect label="Role" defaultValue="agent" />
          </div>
        </ActionForm>
        <p className="text-slate-600">
          We don&apos;t email invitations yet. Send them this link: <span className="font-medium break-all text-slate-900">{siteUrl("/signup", company.slug)}</span>
        </p>
      </section>

      {invitations.data.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Waiting to join</h2>
          <ul className="divide-y divide-slate-300 border-y border-slate-300">
            {invitations.data.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <span className="min-w-40 flex-1 break-all font-medium">{invitation.email}</span>
                <span>{ROLE_NAMES[invitation.role]}</span>
                <span className="text-slate-600">
                  {new Date(invitation.expires_at) < new Date() ? "Expired" : `Expires ${formatDay(invitation.expires_at)}`}
                </span>
                <ActionForm action={cancelInvitation} button="Cancel invitation" buttonStyle={secondaryButton} className="">
                  <input type="hidden" name="id" value={invitation.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function RoleSelect({ label, defaultValue }: { label: string; defaultValue: Role }) {
  return (
    <select name="role" aria-label={label} defaultValue={defaultValue} className={inputStyle}>
      {STAFF_ROLES.map((role) => <option key={role} value={role}>{ROLE_NAMES[role]}</option>)}
    </select>
  );
}
