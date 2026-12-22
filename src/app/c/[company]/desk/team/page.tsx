import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Badge, Field, inputStyle, PageHeader, Panel, secondaryButton } from "@/components/ui";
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
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Team" intro="The people who answer your customers." />

      <Panel title="People">
        <ul className="divide-y divide-line border-t border-line">
          {members.data.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
              <span className="min-w-40 flex-1">
                <span className="font-medium">{member.full_name}</span>
                {member.role === "agent" && !member.is_available && <span className="block text-sm text-muted">Away, not getting new tickets</span>}
              </span>
              <ActionForm action={updateMember} button="Save" buttonStyle={secondaryButton} className="flex flex-wrap items-center gap-4">
                <input type="hidden" name="id" value={member.id} />
                <RoleSelect label={`Role of ${member.full_name}`} defaultValue={member.role} />
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="is_active" defaultChecked={member.is_active} className="size-4 accent-brand" />
                  Has access
                </label>
              </ActionForm>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Invite someone">
        <ActionForm action={inviteStaff} button="Save invitation">
          <Field label="Email" name="email" type="email" autoComplete="off" />
          <div className="space-y-1.5">
            <p className="font-medium">Role</p>
            <RoleSelect label="Role" defaultValue="agent" />
          </div>
        </ActionForm>
        <p className="text-muted">
          We email them this link. If it doesn&apos;t arrive, send it yourself: <span className="font-medium break-all text-slate-900">{siteUrl("/signup", company.slug)}</span>
        </p>
      </Panel>

      {invitations.data.length > 0 && (
        <Panel title="Waiting to join">
          <ul className="divide-y divide-line border-t border-line">
            {invitations.data.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <span className="min-w-40 flex-1 break-all font-medium">{invitation.email}</span>
                <Badge tone="grey">{ROLE_NAMES[invitation.role]}</Badge>
                <span className="text-muted">
                  {new Date(invitation.expires_at) < new Date() ? "Expired" : `Expires ${formatDay(invitation.expires_at)}`}
                </span>
                <ActionForm action={cancelInvitation} button="Cancel invitation" buttonStyle={secondaryButton} className="">
                  <input type="hidden" name="id" value={invitation.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </Panel>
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
