import { Bell, BookOpen, ChartColumn, CircleUser, Contact, Inbox, LayoutDashboard, MessageCircle, ScrollText, Settings, Share2, Users } from "lucide-react";
import { logOut } from "@/app/auth/actions";
import { DeskMenu, type MenuItem } from "@/components/desk-menu";
import { LiveUpdates } from "@/components/live-updates";
import { linkStyle, secondaryButton } from "@/components/ui";
import { requireMember, ROLE_NAMES, type Role } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";

// The frame around every signed-in page.
export default async function DeskLayout({ children }: LayoutProps<"/c/[company]/desk">) {
  const { company, person, membership } = await requireMember();
  const unread = membership.role === "customer" ? 0 : await countUnreadAlerts(company.id, person.id);

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <LiveUpdates companyId={company.id} />
      <DeskMenu company={company.name} items={menuFor(membership.role, unread)}>
        <p className="font-medium break-words">{membership.full_name}</p>
        <p className="mb-3 text-sm text-muted">{ROLE_NAMES[membership.role]}</p>
        {membership.role !== "customer" && <p className="mb-3"><a href={siteUrl("/companies?all=1")} className={linkStyle}>Switch company</a></p>}
        <form action={logOut} method="post"><button className={`w-full ${secondaryButton}`}>Log out</button></form>
      </DeskMenu>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}

// Hiding a link is only tidy. Each page checks the role again, and so does the database.
function menuFor(role: Role, unread: number): MenuItem[] {
  const icon = "size-5 shrink-0";
  const tickets = { href: "/desk", name: "Tickets", icon: <Inbox aria-hidden className={icon} /> };
  const account = { href: "/desk/account", name: "My account", icon: <CircleUser aria-hidden className={icon} /> };
  if (role === "customer") {
    return [tickets, { href: "/desk/chat", name: "New chat", icon: <MessageCircle aria-hidden className={icon} /> }, account];
  }

  const items: MenuItem[] = [tickets, { href: "/desk/alerts", name: "Alerts", icon: <Bell aria-hidden className={icon} />, count: unread }];
  if (role === "team_leader" || role === "admin") {
    items.unshift({ href: "/desk/overview", name: "Overview", icon: <LayoutDashboard aria-hidden className={icon} /> });
    items.push({ href: "/desk/reports", name: "Reports", icon: <ChartColumn aria-hidden className={icon} /> });
  }
  if (role === "admin") {
    items.push(
      { href: "/desk/customers", name: "Customers", icon: <Contact aria-hidden className={icon} /> },
      { href: "/desk/articles", name: "Articles", icon: <BookOpen aria-hidden className={icon} /> },
      { href: "/desk/team", name: "Team", icon: <Users aria-hidden className={icon} /> },
      { href: "/desk/share", name: "Share your chat", icon: <Share2 aria-hidden className={icon} /> },
      { href: "/desk/settings", name: "Settings", icon: <Settings aria-hidden className={icon} /> },
      { href: "/desk/audit", name: "Audit log", icon: <ScrollText aria-hidden className={icon} /> },
    );
  }
  items.push(account);
  return items;
}

async function countUnreadAlerts(companyId: string, personId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("alerts").select("id")
    .eq("company_id", companyId).eq("user_id", personId).is("read_at", null).limit(99);
  if (error) throw new Error(`Could not load alerts: ${error.message}`);
  return data.length;
}
