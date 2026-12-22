import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/access";
import { formatDay, formatMinutes } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

// The shape of what the database function report() returns.
type Group = { name: string; tickets: number; stars: number | null; ratings: number };
type Report = {
  tickets: number; solved: number; late: number;
  first_reply_minutes: number | null; solve_minutes: number | null;
  stars: number | null; ratings: number;
  days: { day: string; tickets: number }[];
  agents: (Group & { solved: number; late: number; first_reply_minutes: number | null })[];
  categories: (Group & { unhappy: number; angry: number })[];
  ai: {
    sorted: number; category_changed: number; urgency_changed: number;
    drafts: number; drafts_unchanged: number; drafts_edited: number; calls: number; failed: number;
  };
};

const PERIODS = [7, 30, 90];

export default async function ReportsPage({ searchParams }: PageProps<"/c/[company]/desk/reports">) {
  const { company } = await requireMember(["team_leader", "admin"]);
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 30;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report", { p_company_id: company.id, p_days: days });
  if (error) throw new Error(`Could not load the report: ${error.message}`);
  const report = data as Report;

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
          <p className="text-slate-600">Tickets reported in the last {days} days.</p>
        </div>
        <nav aria-label="Period" className="flex gap-2">
          {PERIODS.map((period) => (
            <Link
              key={period} href={`/desk/reports?days=${period}`} aria-current={period === days ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-[current=page]:bg-teal-800 aria-[current=page]:text-white"
            >
              {period} days
            </Link>
          ))}
        </nav>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        <Figure name="Tickets" value={String(report.tickets)} />
        <Figure name="Solved" value={String(report.solved)} note={share(report.solved, report.tickets)} />
        <Figure name="With a late reply" value={String(report.late)} note={share(report.late, report.tickets)} />
        <Figure name="Usual time to first reply" value={formatMinutes(report.first_reply_minutes)} />
        <Figure name="Usual time to solve" value={formatMinutes(report.solve_minutes)} />
        <Figure name="Customer rating" value={stars(report)} note={`${report.ratings} ${report.ratings === 1 ? "rating" : "ratings"}`} />
      </dl>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Tickets each day</h2>
        <DayChart days={report.days} />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Where customers are unhappy</h2>
        <p className="text-slate-600">The category with the most unhappy customers comes first. The AI reads the mood from the first message.</p>
        <Table
          heads={["Category", "Tickets", "Unhappy", "Of those, angry", "Rating"]}
          rows={report.categories.map((row) => [row.name, row.tickets, row.unhappy, row.angry, stars(row)])}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Agents</h2>
        <p className="text-slate-600">
          Compare with care. Someone with difficult tickets may solve fewer of them, and a few ratings don&apos;t say much.
        </p>
        <Table
          heads={["Name", "Tickets", "Solved", "Late", "Usual first reply", "Rating"]}
          rows={report.agents.map((row) => [row.name, row.tickets, row.solved, row.late, formatMinutes(row.first_reply_minutes), `${stars(row)} (${row.ratings})`])}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">How well the AI does</h2>
        <Table
          heads={["What", "Total", "Result"]}
          rows={[
            ["Tickets sorted", report.ai.sorted, `staff corrected the category of ${report.ai.category_changed} and the urgency of ${report.ai.urgency_changed}`],
            ["Drafts written", report.ai.drafts, `${report.ai.drafts_unchanged} sent unchanged, ${report.ai.drafts_edited} edited first`],
            ["Requests to the AI", report.ai.calls, `${report.ai.failed} failed`],
          ]}
        />
      </section>
    </div>
  );
}

const share = (part: number, whole: number) => (whole === 0 ? undefined : `${Math.round((part / whole) * 100)}%`);
const stars = ({ stars }: { stars: number | null }) => (stars === null ? "None yet" : `${stars} of 5`);

function Figure({ name, value, note }: { name: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-slate-600">{name}</dt>
      <dd className="text-3xl font-semibold tracking-tight">{value}</dd>
      {note && <dd className="text-sm text-slate-600">{note}</dd>}
    </div>
  );
}

// One bar for each day. Point at a bar to see its number.
function DayChart({ days }: { days: Report["days"] }) {
  const highest = Math.max(...days.map((day) => day.tickets));
  if (highest === 0) return <p className="text-slate-600">No tickets in this period.</p>;

  return (
    <figure className="space-y-2">
      <p className="text-sm text-slate-600">Busiest day: {highest} {highest === 1 ? "ticket" : "tickets"}</p>
      <div aria-hidden className="flex h-44 items-stretch gap-0.5 border-b border-slate-400">
        {days.map(({ day, tickets }) => (
          <div key={day} className="group relative flex flex-1 items-end justify-center">
            <div className="w-full max-w-6 rounded-t bg-teal-700 group-hover:bg-teal-900" style={{ height: `${(tickets / highest) * 100}%` }} />
            <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-slate-900 px-2 py-1 text-sm whitespace-nowrap text-white group-hover:block">
              {formatDay(day)}: {tickets}
            </span>
          </div>
        ))}
      </div>
      <div aria-hidden className="flex justify-between text-sm text-slate-600">
        <span>{formatDay(days[0].day)}</span>
        <span>{formatDay(days[days.length - 1].day)}</span>
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-teal-800">Show as a table</summary>
        <Table heads={["Day", "Tickets"]} rows={days.map(({ day, tickets }) => [formatDay(day), tickets])} />
      </details>
    </figure>
  );
}

function Table({ heads, rows }: { heads: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="text-slate-600">Nothing to show for this period.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="border-b border-slate-400">
          <tr>{heads.map((head) => <th key={head} className="py-2 pr-6 font-semibold">{head}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-300">
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, column) => <td key={column} className="py-3 pr-6 tabular-nums">{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
