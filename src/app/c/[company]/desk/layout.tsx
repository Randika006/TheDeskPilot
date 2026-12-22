import Link from "next/link";
import { logOut } from "@/app/auth/actions";
import { LiveUpdates } from "@/components/live-updates";
import { linkStyle, secondaryButton } from "@/components/ui";
import { requireMember, ROLE_NAMES } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

// The frame around every signed-in page.
export default async function DeskLayout({ children }: LayoutProps<"/c/[company]/desk">) {
  const { company, person, membership } = await requireMember();
  const isStaff = membership.role !== "customer";
  const unread = isStaff ? await countUnreadAlerts(company.id, person.id) : 0;

  return (
    <>
      <LiveUpdates companyId={company.id} />
      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
          <Link href="/desk" className="font-semibold">{company.name}</Link>
          <nav aria-label="Main" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/desk" className={linkStyle}>Tickets</Link>
            {isStaff && (
              <Link href="/desk/alerts" className={linkStyle}>
                Alerts{unread > 0 && <strong className="ml-1 rounded-full bg-red-700 px-2 py-0.5 text-sm text-white">{unread}</strong>}
              </Link>
            )}
            {(membership.role === "team_leader" || membership.role === "admin") && (
              <Link href="/desk/reports" className={linkStyle}>Reports</Link>
            )}
            {membership.role === "admin" && (
              <>
                <Link href="/desk/articles" className={linkStyle}>Articles</Link>
                <Link href="/desk/team" className={linkStyle}>Team</Link>
                <Link href="/desk/settings" className={linkStyle}>Settings</Link>
                <Link href="/desk/audit" className={linkStyle}>Audit log</Link>
              </>
            )}
          </nav>
          <form action={logOut} className="ml-auto flex items-center gap-4">
            <span className="text-sm text-slate-600">{membership.full_name}, {ROLE_NAMES[membership.role]}</span>
            <button className={secondaryButton}>Log out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">{children}</main>
    </>
  );
}

async function countUnreadAlerts(companyId: string, personId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("alerts").select("id")
    .eq("company_id", companyId).eq("user_id", personId).is("read_at", null).limit(99);
  if (error) throw new Error(`Could not load alerts: ${error.message}`);
  return data.length;
}
