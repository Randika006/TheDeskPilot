import Link from "next/link";
import { logOut } from "@/app/auth/actions";
import { LiveUpdates } from "@/components/live-updates";
import { linkStyle, secondaryButton } from "@/components/ui";
import { requireMember, ROLE_NAMES } from "@/lib/access";

// The frame around every signed-in page.
export default async function DeskLayout({ children }: LayoutProps<"/c/[company]/desk">) {
  const { company, membership } = await requireMember();

  return (
    <>
      <LiveUpdates companyId={company.id} />
      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
          <Link href="/desk" className="font-semibold">{company.name}</Link>
          <nav aria-label="Main" className="flex gap-5">
            <Link href="/desk" className={linkStyle}>Tickets</Link>
            {membership.role === "admin" && (
              <>
                <Link href="/desk/team" className={linkStyle}>Team</Link>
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
