import { createClient } from "@supabase/supabase-js";
import { triageTicket } from "../src/lib/ai/server.ts";

// Prepares the demo. See supabase/demo/demo-data.sql for the order of steps.
//   npm run demo:accounts   creates the demo accounts
//   npm run demo:sort       lets the real AI sort the demo tickets
//
// The settings are in .env.demo, which is never uploaded:
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
//   SUPABASE_SECRET_KEY, RUNWARE_API_KEY, DEMO_PASSWORD

const NAMES = ["admin", "leader", "agent1", "agent2", "customer1", "customer2", "customer3", "crafts-admin", "crafts-agent"];
const ADMINS = ["admin", "crafts-admin"];
const emailOf = (name: string) => `${name}@demo.thedeskpilot.net`;

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing in .env.demo`);
  return value;
}

const url = setting("NEXT_PUBLIC_SUPABASE_URL");
const password = setting("DEMO_PASSWORD");
if (password.length < 12) throw new Error("DEMO_PASSWORD needs at least 12 characters, because the site is public");
const connect = (key: string) => createClient(url, setting(key), { auth: { persistSession: false } });

async function createAccounts() {
  const { auth } = connect("SUPABASE_SECRET_KEY");
  for (const name of NAMES) {
    // Nobody can receive email at these addresses, so confirm them here.
    const { error } = await auth.admin.createUser({ email: emailOf(name), password, email_confirm: true });
    if (error && error.code !== "email_exists") throw error;
    console.log(`${emailOf(name)}: ${error ? "already there" : "created"}`);
  }
}

async function sortTickets() {
  for (const name of ADMINS) {
    // Signs in like a person, so the normal security rules decide what it sees.
    const supabase = connect("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    const login = await supabase.auth.signInWithPassword({ email: emailOf(name), password });
    if (login.error) throw login.error;
    const tickets = await supabase.from("tickets").select("id").order("number").overrideTypes<{ id: string }[]>();
    if (tickets.error) throw tickets.error;
    await Promise.all(tickets.data.map((ticket) => triageTicket(ticket.id)));

    const sorted = await supabase.from("ticket_ai").select("ticket_id");
    if (sorted.error) throw sorted.error;
    console.log(`${emailOf(name)}: the AI sorted ${sorted.data.length} of ${tickets.data.length} tickets`);
  }
}

if (process.argv[2] === "accounts") await createAccounts();
else if (process.argv[2] === "sort") await sortTickets();
else console.error('Say what to do: "accounts" or "sort".');
