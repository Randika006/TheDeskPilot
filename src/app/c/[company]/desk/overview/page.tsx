import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Figure, linkStyle, PageHeader, Panel, Table } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { formatMinutes, formatShortTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { SetupGuide } from "./setup-guide";

export const metadata: Metadata = { title: "Overview" };

// The shape of what the database function dashboard() returns.
type Dashboard = {
  reply: number; overdue: number; unassigned: number; new_today: number; solved_today: number;
  first_reply_minutes: number | null; stars: number | null;
  team: { name: string; is_available: boolean; tickets: number }[];
  ratings: { stars: number; comment: string | null; created_at: string; number: number; subject: string }[];
};

// The first page for team leaders and admins: what needs attention right now.
export default async function OverviewPage() {
  const { company, membership } = await requireMember(["team_leader", "admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard", { p_company_id: company.id });
  if (error) throw new Error(`Could not load the overview: ${error.message}`);
  const now = data as Dashboard;

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" intro={`What is happening at ${company.name} right now.`} />
      {membership.role === "admin" && <SetupGuide company={company} />}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Needs attention</h2>
        <dl className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          <Figure name="Overdue" value={now.overdue} href="/desk?show=overdue" isBad={now.overdue > 0} note="The reply time has passed" />
          <Figure name="Unassigned" value={now.unassigned} href="/desk?show=unassigned" isBad={now.unassigned > 0} note="No agent has these" />
          <Figure name="Needs a reply" value={now.reply} href="/desk?show=reply" note="Customers who are waiting" />
        </dl>
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Figure name="New today" value={now.new_today} />
        <Figure name="Solved or closed today" value={now.solved_today} />
        <Figure name="Usual first reply" value={formatMinutes(now.first_reply_minutes)} note="Last 30 days" />
        <Figure name="Customer rating" value={now.stars === null ? "None yet" : `${now.stars} of 5`} note="Last 30 days" />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Agents right now" intro="Each agent and their tickets that aren't solved yet.">
          {now.team.length === 0 ? (
            <p className="text-muted">There are no agents yet.</p>
          ) : (
            <Table
              label="Agents"
              heads={["Agent", "Open tickets", "New tickets"]}
              rows={now.team.map((agent) => [
                agent.name, agent.tickets,
                agent.is_available ? <Badge key="on" tone="green">Getting them</Badge> : <Badge key="off" tone="amber">Away</Badge>,
              ])}
            />
          )}
          <p><Link href="/desk/reports" className={linkStyle}>See the reports</Link></p>
        </Panel>

        <Panel title="Latest ratings">
          {now.ratings.length === 0 ? (
            <p className="text-muted">Customers can rate a ticket when it is solved.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {now.ratings.map((rating) => (
                <li key={rating.number} className="space-y-1 py-3">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Badge tone={rating.stars <= 2 ? "red" : rating.stars === 3 ? "grey" : "green"}>{rating.stars} of 5</Badge>
                    <Link href={`/desk/tickets/${rating.number}`} className={`min-w-0 break-words ${linkStyle}`}>{rating.subject}</Link>
                    <span className="text-sm text-muted">{formatShortTime(rating.created_at)}</span>
                  </p>
                  {rating.comment && <p className="break-words">{rating.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
