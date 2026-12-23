import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Badge, dangerButton, Field, Figure, linkStyle, PageHeader, Panel, secondaryButton } from "@/components/ui";
import { getRootDomain } from "@/lib/company-address";
import { formatDay, formatTime } from "@/lib/format";
import { requirePlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { setAI, setPaused } from "../../actions";
import { PlatformFrame } from "../../frame";
import { HistoryList } from "../../history-list";

// The company's name in the browser tab. Nothing is shown to anyone else: the
// database refuses them, and the title stays "Company".
export async function generateMetadata({ params }: PageProps<"/platform/companies/[id]">): Promise<Metadata> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("platform_company", { p_company_id: (await params).id });
  return { title: (data as Details | null)?.name ?? "Company" };
}

type Details = {
  id: string; name: string; slug: string; created_at: string; paused_at: string | null; pause_reason: string | null; ai_enabled: boolean;
  admins: { name: string; email: string }[]; staff: number; customers: number; tickets: number; tickets_ever: number; overdue: number;
  last_ticket_at: string | null; emails_today: number; ai_calls: number; ai_failed: number; ai_tokens: number;
};

export default async function PlatformCompanyPage({ params }: PageProps<"/platform/companies/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_company", { p_company_id: id });
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  if (!data) notFound();
  const company = data as Details;

  return (
    <PlatformFrame>
      <Link href="/platform" className={`inline-flex items-center gap-1.5 ${linkStyle}`}><ArrowLeft aria-hidden className="size-4" /> All companies</Link>
      <PageHeader title={company.name} intro={`${company.slug}.${getRootDomain()}, since ${formatDay(company.created_at)}`}>
        <p className="flex gap-2">
          {company.paused_at ? <Badge tone="amber">Paused</Badge> : <Badge tone="green">Open</Badge>}
          <Badge tone="grey">AI {company.ai_enabled ? "on" : "off"}</Badge>
        </p>
      </PageHeader>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Figure name="Staff" value={company.staff} />
        <Figure name="Customers" value={company.customers} />
        <Figure name="Tickets" value={company.tickets} note={`Last 30 days, ${company.tickets_ever} in total`} />
        <Figure name="Overdue now" value={company.overdue} note={company.last_ticket_at ? `Last ticket: ${formatTime(company.last_ticket_at)}` : "No tickets yet"} />
        <Figure name="AI requests" value={company.ai_calls} note={`Last 30 days, ${company.ai_failed} failed, ${Number(company.ai_tokens).toLocaleString("en-GB")} tokens`} />
        <Figure name="Emails" value={company.emails_today} note="Last 24 hours" />
      </dl>

      <Panel title="Admins" intro="The people to contact about this company.">
        <ul className="divide-y divide-line border-t border-line">
          {company.admins.map((admin) => (
            <li key={admin.email} className="flex flex-wrap gap-x-4 py-3">
              <span className="font-medium">{admin.name}</span><a href={`mailto:${admin.email}`} className={`break-all ${linkStyle}`}>{admin.email}</a>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* The keys redraw the forms after a change. */}
        {company.paused_at ? (
          <Panel key="paused" title="This company is paused" intro={`Since ${formatTime(company.paused_at)}. Reason: ${company.pause_reason}`}>
            <ActionForm action={setPaused} button="Open it again">
              <input type="hidden" name="id" value={company.id} />
            </ActionForm>
          </Panel>
        ) : (
          <Panel key="open" title="Pause this company" intro="Its staff and customers can't use the desk until you open it again. Nothing is deleted. Its admins can read your reason afterwards.">
            <ActionForm action={setPaused} button="Pause this company" buttonStyle={dangerButton}>
              <input type="hidden" name="id" value={company.id} />
              <input type="hidden" name="is_paused" value="yes" />
              <Field label="Reason" name="reason" minLength={5} maxLength={300} autoComplete="off" />
              <label className="flex items-start gap-2">
                <input type="checkbox" name="confirm" required className="mt-1 size-4 shrink-0 accent-red-700" />
                I understand that its staff and customers can&apos;t use the desk until I open it again.
              </label>
            </ActionForm>
          </Panel>
        )}
        <Panel title="AI" intro="When it is off, tickets still work, but nothing is sorted, translated, summarised or drafted. Staff set the category and urgency themselves.">
          <ActionForm action={setAI} button={company.ai_enabled ? "Switch the AI off" : "Switch the AI on"} buttonStyle={secondaryButton}>
            <input type="hidden" name="id" value={company.id} />
            <input type="hidden" name="is_enabled" value={company.ai_enabled ? "no" : "yes"} />
          </ActionForm>
        </Panel>
      </div>

      <Panel title="History"><HistoryList companyId={company.id} /></Panel>
    </PlatformFrame>
  );
}
