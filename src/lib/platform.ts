import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getPerson } from "./access";
import { safeNext } from "./form";
import { createClient } from "./supabase/server";

// The panel for the owners of DeskPilot. The database decides who they are:
// see supabase/migrations/..._platform.sql

type Access = "none" | "needs_code" | "open";

export async function getPlatformAccess(): Promise<Access> {
  if (!(await getPerson())) return "none";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_access");
  if (error) throw new Error(`Could not check your access: ${error.message}`);
  return data as Access;
}

// Someone who isn't logged in, for example because the login ran out, goes to
// the login first and comes back here afterwards. Only a logged-in person who
// isn't a superadmin is told that the page doesn't exist.
export async function sendStrangersToLogin(): Promise<void> {
  if (await getPerson()) return;
  const next = safeNext((await headers()).get("x-visitor-path"));
  redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}

// Put this at the top of every page and action of the panel. For other people
// the page doesn't seem to exist.
export async function requirePlatformAdmin(): Promise<void> {
  const access = await getPlatformAccess();
  if (access === "none") {
    await sendStrangersToLogin();
    notFound();
  }
  if (access === "needs_code") redirect("/platform/code");
}
