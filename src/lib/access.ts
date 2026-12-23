import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getRootDomain, getVisitorHost, readAddress } from "./company-address";
import { safeNext, toName } from "./form";
import { createClient } from "./supabase/server";

// Answers "which company is this, who is signed in, and what is their role?"
// cache() means each question is asked only once per page.

export type Role = "customer" | "agent" | "team_leader" | "admin";

export const ROLE_NAMES: Record<Role, string> = {
  customer: "Customer",
  agent: "Agent",
  team_leader: "Team leader",
  admin: "Admin",
};
export const STAFF_ROLES: Role[] = ["agent", "team_leader", "admin"];

// The first page after logging in.
export const homeOf = (role: Role) => (role === "team_leader" || role === "admin" ? "/desk/overview" : "/desk");

export type Company = { id: string; name: string; slug: string; is_paused: boolean };
export type Membership = { id: string; role: Role; full_name: string };

export const getCompany = cache(async (): Promise<Company | null> => {
  const address = readAddress(getVisitorHost(await headers()), getRootDomain());
  if (address.type !== "company") return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_company", { p_slug: address.slug }).maybeSingle<Company>();
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  return data;
});

// getClaims checks that the session is genuine. Never trust the cookie alone.
export const getPerson = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  return {
    id: data.claims.sub,
    email: data.claims.email ?? "",
    name: toName(data.claims.user_metadata?.full_name, data.claims.email),
  };
});

export const getMembership = cache(async (): Promise<Membership | null> => {
  const [company, person] = await Promise.all([getCompany(), getPerson()]);
  if (!company || !person) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, role, full_name")
    .eq("company_id", company.id)
    .eq("user_id", person.id)
    .eq("is_active", true)
    .maybeSingle<Membership>();
  if (error) throw new Error(`Could not load your role: ${error.message}`);
  return data;
});

// Put this at the top of every private page and action. It sends people to the
// right place. The database rules are the real protection behind it.
export async function requireMember(allowed?: Role[]) {
  const [company, person, membership] = await Promise.all([getCompany(), getPerson(), getMembership()]);
  if (!company) notFound();
  if (company.is_paused) redirect("/"); // the layout explains it there
  if (!person) {
    // Come back to this page after logging in, for example from a link in an email.
    const next = safeNext((await headers()).get("x-visitor-path"));
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  if (!membership) redirect("/welcome");
  if (allowed && !allowed.includes(membership.role)) redirect("/desk");
  return { company, person, membership };
}
