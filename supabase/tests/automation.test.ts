import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

// Every test gets its own new company: an admin, a team leader, three agents
// and a customer.
let db: PGlite;
let company: string;
let admin: string, leader: string, customer: string;
let agents: string[];

async function addMember(companyId: string, role: string, name: string) {
  const id = await addUser(db, `${name}-${crypto.randomUUID()}@example.test`);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [companyId, id, role, name]);
  return id;
}

const addCompany = async () =>
  (await db.query<{ id: string }>("insert into companies (name, slug) values ('Test Ltd', $1) returning id",
    [`test-${crypto.randomUUID().slice(0, 8)}`])).rows[0].id;

const category = async (name: string) =>
  (await db.query<{ id: string }>("select id from categories where company_id = $1 and name = $2", [company, name])).rows[0].id;

const NOT_WORKING = "Service not working"; // urgent, counts as 4
const BILL = "Bill or payment"; // medium, counts as 2
const QUESTION = "Question"; // low, counts as 1

type Ticket = {
  id: string; status: string; priority: string; assigned_to: string | null;
  waiting_since: Date | null; reply_due_at: Date | null; escalation_level: number;
};

const read = async (id: string) => (await db.query<Ticket>("select * from tickets where id = $1", [id])).rows[0];

async function report(categoryName = BILL): Promise<Ticket> {
  const { rows } = await queryAs<{ number: number }>(db, customer,
    "select public.create_ticket($1, 'A problem', 'Please help', '[]', $2) as number", [company, await category(categoryName)]);
  return (await db.query<Ticket>("select * from tickets where company_id = $1 and number = $2", [company, rows[0].number])).rows[0];
}

const reply = (user: string, id: string, internal = false) =>
  queryAs(db, user, "select public.add_message($1, 'Hello', $2)", [id, internal]);
const everyMinute = () => db.query("select private.every_minute()");

// Pretends that the customer has been waiting for a part of the allowed time.
const waitFor = (id: string, share: number) =>
  db.query(`update tickets set waiting_since = now() - (reply_due_at - waiting_since) * $2::float8,
            reply_due_at = now() + (reply_due_at - waiting_since) * (1 - $2::float8) where id = $1`, [id, share]);

const alerts = async (user: string) =>
  (await queryAs<{ kind: string }>(db, user, "select kind from alerts order by created_at, kind")).rows.map((row) => row.kind);

const minutesAllowed = (ticket: Ticket) =>
  Math.round((ticket.reply_due_at!.getTime() - ticket.waiting_since!.getTime()) / 60_000);

const setAvailable = (user: string, available: boolean) =>
  queryAs(db, user, "select public.set_availability($1, $2)", [company, available]);

const saveCategory = (user: string, id: string | null, agentIds: string[], name = BILL) =>
  queryAs(db, user, "select public.save_category($1, $2, $3, 'medium', true, $4)", [company, id, name, agentIds]);

beforeAll(async () => {
  db = await createTestDatabase();
}, 30_000);

beforeEach(async () => {
  company = await addCompany();
  admin = await addMember(company, "admin", "admin");
  leader = await addMember(company, "team_leader", "leader");
  agents = [];
  for (const name of ["agent1", "agent2", "agent3"]) agents.push(await addMember(company, "agent", name));
  customer = await addMember(company, "customer", "customer");
});

describe("fair assignment", () => {
  it("shares 21 equal tickets as 7 each", async () => {
    for (let i = 0; i < 21; i++) await report();
    const { rows } = await db.query<{ count: number }>("select count(*)::int as count from tickets where company_id = $1 group by assigned_to", [company]);
    expect(rows.map((row) => row.count)).toEqual([7, 7, 7]);
  });

  it("counts urgent tickets as more work", async () => {
    const urgent = await report(NOT_WORKING); // 4
    const owners = [];
    for (let i = 0; i < 6; i++) owners.push((await report(QUESTION)).assigned_to); // 1 each
    expect(owners).not.toContain(urgent.assigned_to); // the others have at most 3 each
  });

  it("does not count finished tickets", async () => {
    const first = await report();
    await queryAs(db, leader, "select public.set_ticket_status($1, 'solved')", [first.id]);
    const owners = new Set<string | null>();
    for (let i = 0; i < 3; i++) owners.add((await report()).assigned_to);
    expect(owners.size).toBe(3);
  });

  it("prefers agents who handle the category, even when they are busier", async () => {
    await saveCategory(admin, await category(BILL), [agents[2]]);
    for (let i = 0; i < 4; i++) expect((await report(BILL)).assigned_to).toBe(agents[2]);
    expect((await report(QUESTION)).assigned_to).not.toBe(agents[2]);
  });

  it("skips agents who are away, and uses others if the category's agent is away", async () => {
    await saveCategory(admin, await category(BILL), [agents[0]]);
    await setAvailable(agents[0], false);
    for (let i = 0; i < 4; i++) expect((await report(BILL)).assigned_to).not.toBe(agents[0]);
  });

  it("alerts the team leader if nobody is available, then assigns when someone is back", async () => {
    for (const agent of agents) await setAvailable(agent, false);
    const ticket = await report();
    expect(ticket.assigned_to).toBeNull();
    expect(await alerts(leader)).toEqual(["no_agent"]);

    await everyMinute();
    expect((await read(ticket.id)).assigned_to).toBeNull();
    expect(await alerts(leader)).toEqual(["no_agent"]); // not again every minute

    await setAvailable(agents[1], true);
    await everyMinute();
    expect((await read(ticket.id)).assigned_to).toBe(agents[1]);
    expect(await alerts(agents[1])).toEqual(["assigned"]);
  });

  it("gives a waiting ticket to someone else when its agent leaves the company", async () => {
    const ticket = await report();
    await queryAs(db, admin, "update memberships set is_active = false where user_id = $1", [ticket.assigned_to]);
    await everyMinute();
    const after = await read(ticket.id);
    expect(after.assigned_to).not.toBeNull();
    expect(after.assigned_to).not.toBe(ticket.assigned_to);
  });
});

describe("the audit log", () => {
  it("says the system chose the agent, not the customer who reported the problem", async () => {
    const ticket = await report();
    await queryAs(db, leader, "select public.assign_ticket($1, $2)", [ticket.id, leader]);
    const { rows } = await db.query("select action, actor_id from audit_log where record_id = $1 order by id", [ticket.id]);
    expect(rows).toEqual([
      { action: "INSERT", actor_id: customer },
      { action: "UPDATE", actor_id: null }, // automatic
      { action: "UPDATE", actor_id: leader }, // a person
    ]);
  });
});

describe("two things at the same moment", () => {
  it("does not take a ticket from an agent who just took it", async () => {
    for (const agent of agents) await setAvailable(agent, false);
    const ticket = await report();
    await queryAs(db, agents[2], "select public.assign_ticket($1, $2)", [ticket.id, agents[2]]);
    await setAvailable(agents[0], true);
    // The every-minute check saw the ticket as free just before agent 3 took it.
    await db.query("select private.auto_assign($1, null)", [ticket.id]);
    expect((await read(ticket.id)).assigned_to).toBe(agents[2]);
  });
});

describe("the reply clock", () => {
  it("allows less time for urgent problems", async () => {
    expect(minutesAllowed(await report(NOT_WORKING))).toBe(30);
    expect(minutesAllowed(await report(QUESTION))).toBe(1440);
  });

  it("stops when the staff reply and starts again when the customer answers", async () => {
    const ticket = await report();
    await reply(agents[0], ticket.id, true); // a note is not a reply
    expect((await read(ticket.id)).reply_due_at).toEqual(ticket.reply_due_at);

    await reply(agents[0], ticket.id);
    expect(await read(ticket.id)).toMatchObject({ waiting_since: null, reply_due_at: null });
    await reply(customer, ticket.id);
    expect(minutesAllowed(await read(ticket.id))).toBe(480);
  });

  it("does not restart when the customer writes twice", async () => {
    const ticket = await report();
    await waitFor(ticket.id, 0.5);
    const before = await read(ticket.id);
    await reply(customer, ticket.id);
    expect((await read(ticket.id)).reply_due_at).toEqual(before.reply_due_at);
  });

  it("follows a change of urgency, counted from when the customer started waiting", async () => {
    const ticket = await report(QUESTION);
    await queryAs(db, agents[0], "select public.set_ticket_details($1, null, 'urgent')", [ticket.id]);
    const after = await read(ticket.id);
    expect(after.waiting_since).toEqual(ticket.waiting_since);
    expect(minutesAllowed(after)).toBe(30);
  });

  it("uses the company's own rules", async () => {
    await queryAs(db, admin, "select public.save_reply_rules($1, 5, 10, 15, 20)", [company]);
    expect(minutesAllowed(await report(NOT_WORKING))).toBe(5);
    expect(minutesAllowed(await report(QUESTION))).toBe(20);
  });
});

describe("escalation", () => {
  it("warns the agent, then the team leader, then the admin, once each", async () => {
    const ticket = await report();
    const agent = ticket.assigned_to!;

    await waitFor(ticket.id, 0.5);
    await everyMinute();
    expect(await alerts(agent)).toEqual(["assigned"]);

    for (const [share, level] of [[0.85, 1], [1.1, 2], [2.1, 3]]) {
      // Set the times from the original 8 hours, not from the last step.
      await db.query(`update tickets set waiting_since = now() - interval '480 minutes' * $2::float8,
        reply_due_at = now() + interval '480 minutes' * (1 - $2::float8) where id = $1`, [ticket.id, share]);
      await everyMinute();
      await everyMinute(); // running again changes nothing
      expect((await read(ticket.id)).escalation_level).toBe(level);
    }

    expect(await alerts(agent)).toEqual(["assigned", "due_soon"]);
    expect(await alerts(leader)).toEqual(["overdue"]);
    expect(await alerts(admin)).toEqual(["very_late"]);
  });

  it("alerts the admin if there is no team leader", async () => {
    await db.query("update memberships set is_active = false where user_id = $1", [leader]);
    const ticket = await report();
    await waitFor(ticket.id, 1.1);
    await everyMinute();
    expect(await alerts(admin)).toEqual(["overdue"]);
  });

  it("stops after a reply, and can happen again later", async () => {
    const ticket = await report();
    await waitFor(ticket.id, 1.1);
    await everyMinute();
    await reply(agents[0], ticket.id);
    await everyMinute();
    expect((await read(ticket.id)).escalation_level).toBe(0);

    await reply(customer, ticket.id);
    await waitFor(ticket.id, 1.1);
    await everyMinute();
    expect(await alerts(leader)).toEqual(["overdue", "overdue"]);
  });

  it("is written in the audit log as done by the system", async () => {
    const ticket = await report();
    await waitFor(ticket.id, 1.1);
    await everyMinute();
    const { rows } = await db.query("select actor_id, new_data ->> 'escalation_level' as level from audit_log where record_id = $1 order by id desc limit 1", [ticket.id]);
    expect(rows).toEqual([{ actor_id: null, level: "2" }]);
  });

  it("closes a solved ticket after 7 days", async () => {
    const [old, recent] = [await report(), await report()];
    await db.query("update tickets set status = 'solved', solved_at = now() - interval '8 days' where id = $1", [old.id]);
    await db.query("update tickets set status = 'solved', solved_at = now() - interval '6 days' where id = $1", [recent.id]);
    await everyMinute();
    expect((await read(old.id)).status).toBe("closed");
    expect((await read(recent.id)).status).toBe("solved");
  });
});

describe("who can do what", () => {
  it("only admins change settings", async () => {
    for (const user of [leader, agents[0], customer]) {
      await expect(saveCategory(user, null, [], "New one")).rejects.toThrow(/Only admins/);
      await expect(queryAs(db, user, "select public.save_reply_rules($1, 1, 1, 1, 1)", [company])).rejects.toThrow(/Only admins/);
    }
  });

  it("customers cannot change urgency, set availability or run the check", async () => {
    const ticket = await report();
    await expect(queryAs(db, customer, "select public.set_ticket_details($1, null, 'urgent')", [ticket.id])).rejects.toThrow(/Ticket not found/);
    await expect(setAvailable(customer, false)).rejects.toThrow(/Only staff/);
    for (const user of [customer, admin]) {
      await expect(queryAs(db, user, "select private.every_minute()")).rejects.toThrow(/permission denied/);
    }
  });

  it("another company sees nothing, changes nothing and gets no tickets", async () => {
    const other = await addCompany();
    const otherAdmin = await addMember(other, "admin", "other-admin");
    const otherAgent = await addMember(other, "agent", "other-agent");
    await saveCategory(admin, await category(BILL), [agents[0]]);
    const ticket = await report();

    for (const table of ["categories", "agent_categories", "reply_rules", "alerts"]) {
      const total = await db.query(`select 1 from ${table} where company_id = $1`, [company]);
      expect(total.rows.length, table).toBeGreaterThan(0);
      const seen = await queryAs(db, otherAdmin, `select 1 from ${table} where company_id = $1`, [company]);
      expect(seen.rows, table).toEqual([]);
      await expect(queryAs(db, null, `select 1 from ${table}`)).rejects.toThrow(/permission denied/);
    }

    const bill = await category(BILL);
    await expect(saveCategory(otherAdmin, bill, [])).rejects.toThrow(/Only admins/);
    await expect(queryAs(db, otherAdmin, "select public.save_category($1, $2, 'Hacked', 'low', true, '{}')", [other, bill]))
      .rejects.toThrow(/Category not found/);
    await expect(queryAs(db, otherAdmin, "select public.set_ticket_details($1, null, 'low')", [ticket.id])).rejects.toThrow(/Ticket not found/);
    // An agent of another company cannot be added to a category.
    await saveCategory(admin, bill, [otherAgent]);
    expect((await db.query("select 1 from agent_categories where user_id = $1", [otherAgent])).rows).toEqual([]);
  });

  it("people see and mark only their own alerts", async () => {
    const ticket = await report();
    const agent = ticket.assigned_to!;
    const colleague = agents.find((id) => id !== agent)!;
    expect(await alerts(colleague)).toEqual([]);
    expect(await alerts(customer)).toEqual([]);
    expect((await queryAs(db, colleague, "update alerts set read_at = now()")).affectedRows).toBe(0);
    expect((await queryAs(db, agent, "update alerts set read_at = now()")).affectedRows).toBe(1);
    await expect(queryAs(db, agent, "update alerts set kind = 'overdue'")).rejects.toThrow(/permission denied/);
  });

  it("customers see the categories, but not who handles them or the reply rules", async () => {
    expect((await queryAs(db, customer, "select 1 from categories")).rows).toHaveLength(4);
    for (const table of ["agent_categories", "reply_rules"]) {
      expect((await queryAs(db, customer, `select 1 from ${table}`)).rows).toEqual([]);
    }
  });
});
