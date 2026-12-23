import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Figure, linkStyle, PageHeader, Pages, PAGE_SIZE, Panel, SearchForm, Table } from "@/components/ui";
import { getRootDomain } from "@/lib/company-address";
import { formatDay, formatTime } from "@/lib/format";
import { readPage } from "@/lib/form";
import { requirePlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { PlatformFrame } from "./frame";

export const metadata: Metadata = { title: "Companies" };

type Overview = {
  companies: number; new_companies: number; paused: number; people: number; tickets: number;
  ai_calls: number; ai_failed: number; emails_today: number;
};
type Row = {
  id: string; name: string; slug: string; created_at: string; is_paused: boolean; ai_enabled: boolean;
  staff: number; customers: number; tickets: number; last_ticket_at: string | null;
};
const EMAIL_LIMIT = 40; // the same as in private.count_email

export default async function PlatformPage({ searchParams }: PageProps<"/platform">) {
  await requirePlatformAdmin();
  const { search, page } = readPage(await searchParams);
  const supabase = await createClient();
  const [overview, list, lastCheck] = await Promise.all([
    supabase.rpc("platform_overview"),
    supabase.rpc("platform_companies", { p_search: search, p_page: page }),
    supabase.rpc("platform_last_check"),
  ]);
  if (overview.error || list.error) throw new Error(`Could not load the panel: ${(overview.error ?? list.error)?.message}`);
  const now = overview.data as Overview;
  const companies = list.data as Row[];
  const checkedAt = lastCheck.data as string | null;
  // It runs every minute, so five minutes without it means that something is wrong.
  const isLate = !checkedAt || isOlderThan(checkedAt, 5);

  return (
    <PlatformFrame>
      <PageHeader title="All companies" intro="Numbers only. You can't read any company's tickets or messages, and neither can this page." />
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Figure name="Companies" value={now.companies} note={`${now.new_companies} new in 30 days, ${now.paused} paused`} />
        <Figure name="People" value={now.people} note="Staff and customers" />
        <Figure name="Tickets" value={now.tickets} note="Last 30 days" />
        <Figure name="AI requests" value={now.ai_calls} note={`Last 30 days, ${now.ai_failed} failed${now.ai_failed > now.ai_calls / 10 ? ", more than 1 in 10" : ""}`} isBad={now.ai_failed > now.ai_calls / 10} />
        <Figure name="Our emails" value={`${now.emails_today} of ${EMAIL_LIMIT}`} note={`Last 24 hours, without login emails${now.emails_today >= EMAIL_LIMIT ? ". The limit is reached" : ""}`} isBad={now.emails_today >= EMAIL_LIMIT} />
        <Figure name="Deadline check" value={isLate ? "Not running" : "Working"} note={checkedAt ? `Last: ${formatTime(checkedAt)}` : "No time is known"} isBad={isLate} />
      </dl>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{search ? `Results for ${search}` : "Newest first"}</h2>
          <SearchForm action="/platform" search={search} label="Name or address" />
        </div>
        <Table
          label="Companies"
          empty={search ? "No company matches that search." : "No companies yet."}
          heads={["Company", "Status", "Staff", "Customers", "Tickets in 30 days", "Last ticket", "Since"]}
          rows={companies.slice(0, PAGE_SIZE).map((company) => [
            <span key="name" className="block min-w-40">
              <Link href={`/platform/companies/${company.id}`} className={linkStyle}>{company.name}</Link>
              <span className="block text-sm text-muted">{company.slug}.{getRootDomain()}</span>
            </span>,
            <span key="status" className="flex flex-wrap gap-1.5">
              {company.is_paused ? <Badge tone="amber">Paused</Badge> : <Badge tone="green">Open</Badge>}
              {!company.ai_enabled && <Badge tone="grey">AI off</Badge>}
            </span>,
            company.staff, company.customers, company.tickets,
            company.last_ticket_at ? formatDay(company.last_ticket_at) : "Never", formatDay(company.created_at),
          ])}
        />
        {search && companies.length === 0 && <p><Link href="/platform" className={linkStyle}>Show all companies</Link></p>}
        <Pages page={page} hasMore={companies.length > PAGE_SIZE} link={(number) => `/platform?${new URLSearchParams({ search, page: String(number) })}`} />
      </Panel>
    </PlatformFrame>
  );
}

const isOlderThan = (date: string, minutes: number) => Date.now() - new Date(date).getTime() > minutes * 60_000;
