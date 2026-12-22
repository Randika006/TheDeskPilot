import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs, queryAsServer } from "./test-database";

// Problems that we found by attacking and testing our own system. Each test
// failed before the fix, and makes sure the problem never comes back.
let db: PGlite;
let company: string;
let admin: string, admin2: string, leader: string, agent: string, agent2: string, customer: string;

async function addMember(companyId: string, role: string, name: string) {
  const id = await addUser(db, `${name}-${crypto.randomUUID()}@example.test`);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [companyId, id, role, name]);
  return id;
}

const addCompany = async () =>
  (await db.query<{ id: string }>("insert into companies (name, slug) values ('Test Ltd', $1) returning id",
    [`test-${crypto.randomUUID().slice(0, 8)}`])).rows[0].id;

const emailOf = async (user: string) =>
  (await db.query<{ email: string }>("select email from auth.users where id = $1", [user])).rows[0].email;
const invite = (by: string, email: string, role: string) =>
  queryAs(db, by, "insert into invitations (company_id, email, role, invited_by) values ($1, $2, $3, $4)", [company, email, role, by]);
const accept = (user: string) => queryAs(db, user, "select public.accept_invitation($1, 'Name')", [company]);
const setMember = (user: string, change: string) =>
  queryAs(db, admin, `update memberships set ${change} where company_id = $1 and user_id = $2`, [company, user]);

type Ticket = { id: string; status: string; assigned_to: string | null; late_replies: number };
const read = async (id: string) => (await db.query<Ticket>("select * from tickets where id = $1", [id])).rows[0];
async function report(): Promise<Ticket> {
  const { rows } = await queryAs<{ number: number }>(db, customer, "select public.create_ticket($1, 'A problem', 'Please help') as number", [company]);
  return (await db.query<Ticket>("select * from tickets where company_id = $1 and number = $2", [company, rows[0].number])).rows[0];
}
const waited = (id: string, share: number) =>
  db.query(`update tickets set waiting_since = now() - interval '480 minutes' * $2::float8,
    reply_due_at = now() + interval '480 minutes' * (1 - $2::float8) where id = $1`, [id, share]);
const everyMinute = () => db.query("select private.every_minute()");

beforeAll(async () => {
  db = await createTestDatabase();
}, 30_000);

beforeEach(async () => {
  company = await addCompany();
  admin = await addMember(company, "admin", "admin");
  admin2 = await addMember(company, "admin", "admin2");
  leader = await addMember(company, "team_leader", "leader");
  agent = await addMember(company, "agent", "agent");
  agent2 = await addMember(company, "agent", "agent2");
  customer = await addMember(company, "customer", "customer");
});

describe("invitations", () => {
  it("don't let a blocked person back in", async () => {
    await invite(admin, await emailOf(customer), "agent");
    await setMember(customer, "is_active = false");
    await expect(accept(customer)).rejects.toThrow(/No open invitation/);
  });

  it("stop working when the admin who sent them is removed", async () => {
    const friend = await addUser(db, `friend-${crypto.randomUUID()}@example.test`);
    await invite(admin2, await emailOf(friend), "admin");
    await setMember(admin2, "is_active = false");
    await expect(accept(friend)).rejects.toThrow(/No open invitation/);
    expect((await queryAs(db, friend, "select public.my_invitation($1) as role", [company])).rows).toEqual([{ role: null }]);
  });

  it("are refused for people who are already on the team, or blocked", async () => {
    await expect(invite(admin, await emailOf(agent), "team_leader")).rejects.toThrow(/already on the team/);
    await setMember(agent, "is_active = false");
    await expect(invite(admin, await emailOf(agent), "agent")).rejects.toThrow(/already on the team/);
  });

  it("let a customer join the staff", async () => {
    await invite(admin, await emailOf(customer), "agent");
    await accept(customer);
    expect((await db.query("select role from memberships where company_id = $1 and user_id = $2", [company, customer])).rows).toEqual([{ role: "agent" }]);
  });
});

describe("tickets of people who leave the staff", () => {
  it("move to someone else when an agent becomes a customer", async () => {
    const ticket = await report();
    await setMember(ticket.assigned_to!, "role = 'customer'");
    await everyMinute();
    expect([agent, agent2]).toContain((await read(ticket.id)).assigned_to);
    expect((await read(ticket.id)).assigned_to).not.toBe(ticket.assigned_to);
  });

  it("warn the team leader if nobody else can take them", async () => {
    const ticket = await report();
    for (const user of [agent, agent2]) await setMember(user, "is_active = false");
    await waited(ticket.id, 0.9);
    await everyMinute();
    const { rows } = await queryAs<{ kind: string }>(db, leader, "select kind from alerts");
    expect(rows).toEqual([{ kind: "due_soon" }]);
  });
});

describe("reports", () => {
  it("give a rating to the agent who had the ticket when it was rated", async () => {
    const ticket = await report();
    const [first, second] = ticket.assigned_to === agent ? [agent, agent2] : [agent2, agent];
    await queryAs(db, leader, "select public.set_ticket_status($1, 'solved')", [ticket.id]);
    await queryAs(db, customer, "select public.rate_ticket($1, 1, '')", [ticket.id]);
    await queryAs(db, leader, "select public.assign_ticket($1, $2)", [ticket.id, second]);

    const { rows } = await queryAs<{ report: { agents: { name: string; tickets: number; ratings: number }[] } }>(
      db, leader, "select public.report($1, 7) as report", [company]);
    const name = (id: string) => (id === agent ? "agent" : "agent2");
    const row = (id: string) => rows[0].report.agents.find((a) => a.name === name(id));
    expect(row(first)).toMatchObject({ tickets: 0, ratings: 1 });
    expect(row(second)).toMatchObject({ tickets: 1, ratings: 0 });
  });

  it("still count a missed deadline after the urgency is lowered", async () => {
    const ticket = await report();
    await waited(ticket.id, 1.1);
    await queryAs(db, agent, "select public.set_ticket_details($1, null, 'low')", [ticket.id]);
    expect((await read(ticket.id)).late_replies).toBe(1);
  });
});

describe("settings", () => {
  it("saving a category keeps agents who are switched off", async () => {
    const save = (id: string | null, agents: string[]) =>
      queryAs(db, admin, "select public.save_category($1, $2, 'Router', 'high', true, $3)", [company, id, agents]);
    await save(null, [agent, agent2]);
    const id = (await db.query<{ id: string }>("select id from categories where company_id = $1 and name = 'Router'", [company])).rows[0].id;
    await setMember(agent, "is_active = false");
    await save(id, [agent2]); // the page doesn't show the agent who is switched off
    expect((await db.query("select 1 from agent_categories where category_id = $1", [id])).rows).toHaveLength(2);
    await save(id, []); // but unticking a visible agent works
    expect((await db.query("select user_id from agent_categories where category_id = $1", [id])).rows).toEqual([{ user_id: agent }]);
  });
});

describe("the AI", () => {
  it("doesn't sort the same ticket twice at the same time, but tries again after two minutes", async () => {
    const ticket = await report();
    const get = async () => (await queryAsServer<{ t: object | null }>(db, "select public.ai_get_ticket($1) as t", [ticket.id])).rows[0].t;
    expect(await get()).not.toBeNull();
    expect(await get()).toBeNull();
    await db.query("update ai_claims set claimed_at = now() - interval '3 minutes' where ticket_id = $1", [ticket.id]);
    expect(await get()).not.toBeNull();
  });

  it("only writes a draft for staff of the ticket's own company", async () => {
    const ticket = await report();
    const stranger = await addMember(await addCompany(), "admin", "stranger");
    for (const user of [stranger, customer]) {
      const { rows } = await queryAsServer(db, "select public.ai_save_draft($1, $2) as id", [ticket.id, user]);
      expect(rows).toEqual([{ id: null }]);
    }
  });

  it("has a limit for all companies together", async () => {
    const allowed = async () => (await queryAsServer<{ ok: boolean }>(db, "select public.ai_allowed($1) as ok", [company])).rows[0].ok;
    expect(await allowed()).toBe(true);
    const others = [await addCompany(), await addCompany()];
    for (const other of others) {
      await db.query("insert into ai_calls (company_id, feature, model, milliseconds) select $1, 'triage', 'x', 1 from generate_series(1, 500)", [other]);
    }
    expect(await allowed()).toBe(false);
    await db.query("delete from ai_calls");
  });
});

describe("limits", () => {
  it("one person can create 5 companies a day", async () => {
    const person = await addUser(db, `many-${crypto.randomUUID()}@example.test`);
    const create = () => queryAs(db, person, "select public.create_company('Test Ltd', $1, 'Name')", [`c-${crypto.randomUUID().slice(0, 8)}`]);
    for (let i = 0; i < 5; i++) await create();
    await expect(create()).rejects.toThrow(/Too many companies/);
  });

  it("a customer can send 60 messages an hour, and staff are not limited", async () => {
    const ticket = await report(); // the first message
    const send = (user: string) => queryAs(db, user, "select public.add_message($1, 'Hello')", [ticket.id]);
    for (let i = 0; i < 59; i++) await send(customer);
    await expect(send(customer)).rejects.toThrow(/Too many messages/);
    for (let i = 0; i < 61; i++) await send(agent);
  });

  it("a person can upload 40 files an hour", async () => {
    const upload = () => queryAs(db, customer, "insert into storage.objects (bucket_id, name) values ('attachments', $1)",
      [`${company}/${customer}/${crypto.randomUUID()}`]);
    for (let i = 0; i < 40; i++) await upload();
    await expect(upload()).rejects.toThrow(/row-level security/);
  });
});
