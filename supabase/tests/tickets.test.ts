import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

// Company A has a leader, two agents and two customers. Company B is the
// outsider: its admin and customer must never reach anything in A.
let db: PGlite;
let a: string;
let b: string;
const people = {
  leader: "", agent: "", agent2: "", customer: "", customer2: "", outsiderAdmin: "", outsiderCustomer: "",
};
let ticket: { id: string; number: number };

const TABLES = ["tickets", "messages", "attachments"];

async function addMember(company: string, role: string, name: string) {
  const id = await addUser(db, `${name}@example.test`);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [company, id, role, name]);
  return id;
}

async function addCompany(slug: string) {
  const result = await db.query<{ id: string }>("insert into companies (name, slug) values ($1, $1) returning id", [slug]);
  return result.rows[0].id;
}

// What happens when a browser uploads a file, before it is linked to a message.
const upload = (user: string, path: string) =>
  queryAs(db, user, "insert into storage.objects (bucket_id, name, metadata) values ('attachments', $1, $2)",
    [path, { mimetype: "image/png", size: 1234 }]);

const createTicket = async (user: string, company: string, files: object[] = []) => {
  const created = await queryAs<{ number: number }>(db, user,
    "select public.create_ticket($1, 'Internet is down', 'No connection since morning', $2) as number", [company, JSON.stringify(files)]);
  const { rows } = await db.query<{ id: string; number: number }>(
    "select id, number from tickets where company_id = $1 and number = $2", [company, created.rows[0].number]);
  return rows[0];
};

const reply = (user: string, id: string, internal = false, files: object[] = []) =>
  queryAs(db, user, "select public.add_message($1, 'Hello', $2, $3)", [id, internal, JSON.stringify(files)]);
const assign = (user: string, id: string, to: string | null) =>
  queryAs(db, user, "select public.assign_ticket($1, $2)", [id, to]);
const setStatus = (user: string, id: string, status: string) =>
  queryAs(db, user, "select public.set_ticket_status($1, $2)", [id, status]);

const read = async (id: string) =>
  (await db.query<{ status: string; assigned_to: string | null; solved_at: Date | null }>(
    "select status, assigned_to, solved_at from tickets where id = $1", [id])).rows[0];

beforeAll(async () => {
  db = await createTestDatabase();
  a = await addCompany("alpha");
  b = await addCompany("beta");
  people.leader = await addMember(a, "team_leader", "leader");
  people.agent = await addMember(a, "agent", "agent");
  people.agent2 = await addMember(a, "agent", "agent2");
  people.customer = await addMember(a, "customer", "customer");
  people.customer2 = await addMember(a, "customer", "customer2");
  // Automatic assignment has its own tests. Here everyone is away, so tickets stay free.
  await db.query("update memberships set is_available = false");
  people.outsiderAdmin = await addMember(b, "admin", "outsider-admin");
  people.outsiderCustomer = await addMember(b, "customer", "outsider-customer");
}, 30_000);

// Every test starts with a fresh ticket from the first customer, with one file.
beforeEach(async () => {
  const path = `${a}/${people.customer}/${crypto.randomUUID()}`;
  await upload(people.customer, path);
  ticket = await createTicket(people.customer, a, [{ path, name: "router.png" }]);
});

// What a customer reads instead of the tickets table.
const myTickets = (user: string, company: string) =>
  queryAs<Record<string, unknown>>(db, user, "select * from public.my_tickets($1)", [company]);

describe("who can see a ticket", () => {
  it.each(TABLES)("only its customer and the company's staff can read %s", async (table) => {
    // Customers read their tickets through my_tickets(), not the table.
    const filter = {
      tickets: "id = $1",
      messages: "ticket_id = $1",
      attachments: "message_id in (select id from messages where ticket_id = $1)",
    }[table];
    const count = async (user: string) => table === "tickets" && user === people.customer
      ? (await myTickets(user, a)).rows.filter((row) => row.id === ticket.id).length
      : (await queryAs(db, user, `select 1 from ${table} where ${filter}`, [ticket.id])).rows.length;

    for (const user of [people.customer, people.agent, people.leader]) expect(await count(user)).toBe(1);
    for (const user of [people.customer2, people.outsiderAdmin, people.outsiderCustomer]) expect(await count(user)).toBe(0);
    await expect(queryAs(db, null, `select 1 from ${table}`)).rejects.toThrow(/permission denied/);
  });

  it("customers can't read the tickets table, so they never see the urgency", async () => {
    for (const user of [people.customer, people.customer2, people.outsiderCustomer]) {
      expect((await queryAs(db, user, "select 1 from tickets")).rows).toEqual([]);
    }
    const [row] = (await myTickets(people.customer, a)).rows.filter((one) => one.id === ticket.id);
    expect(row).toMatchObject({ number: ticket.number, subject: "Internet is down", status: "new" });
    for (const hidden of ["priority", "escalation_level", "late_replies", "waiting_since", "assigned_at", "assigned_to", "customer_id"]) {
      expect(row).not.toHaveProperty(hidden);
    }
  });

  it("my_tickets shows only your own tickets in that company", async () => {
    expect((await myTickets(people.customer2, a)).rows.some((row) => row.id === ticket.id)).toBe(false);
    expect((await myTickets(people.customer, b)).rows).toEqual([]); // not a member there
    expect((await myTickets(people.outsiderCustomer, a)).rows).toEqual([]);
    await expect(queryAs(db, null, "select * from public.my_tickets($1)", [a])).rejects.toThrow(/permission denied/);
  });

  it("nobody can write to the tables directly", async () => {
    for (const user of [people.customer, people.leader]) {
      await expect(queryAs(db, user, "update tickets set status = 'closed'")).rejects.toThrow(/permission denied/);
      await expect(queryAs(db, user, "delete from messages")).rejects.toThrow(/permission denied/);
      await expect(queryAs(db, user, "update messages set body = 'x'")).rejects.toThrow(/permission denied/);
    }
  });

  it("outsiders cannot act on it, even if they know its id", async () => {
    for (const user of [people.customer2, people.outsiderAdmin, people.outsiderCustomer]) {
      await expect(reply(user, ticket.id)).rejects.toThrow(/Ticket not found/);
      await expect(setStatus(user, ticket.id, "closed")).rejects.toThrow(/Ticket not found/);
      await expect(assign(user, ticket.id, user)).rejects.toThrow(/Ticket not found/);
    }
    await expect(createTicket(people.outsiderCustomer, a)).rejects.toThrow(/Only customers/);
  });

  it("a customer who is switched off loses their tickets", async () => {
    await db.query("update memberships set is_active = false where user_id = $1", [people.customer]);
    const seen = await myTickets(people.customer, a);
    await expect(reply(people.customer, ticket.id)).rejects.toThrow(/Ticket not found/);
    await db.query("update memberships set is_active = true where user_id = $1", [people.customer]);
    expect(seen.rows).toEqual([]);
  });
});

describe("internal notes", () => {
  it("are hidden from the customer, with their files", async () => {
    const path = `${a}/${people.agent}/${crypto.randomUUID()}`;
    await upload(people.agent, path);
    await reply(people.agent, ticket.id, true, [{ path, name: "secret.png" }]);

    const messages = await queryAs(db, people.customer, "select 1 from messages where ticket_id = $1", [ticket.id]);
    expect(messages.rows).toHaveLength(1); // only their own first message
    const canOpen = async (user: string) =>
      (await queryAs(db, user, "select 1 from storage.objects where name = $1", [path])).rows.length;
    expect(await canOpen(people.customer)).toBe(0);
    expect(await canOpen(people.agent2)).toBe(1);
    expect((await read(ticket.id)).status).toBe("new"); // the customer is still waiting
  });

  it("cannot be written by a customer", async () => {
    await expect(reply(people.customer, ticket.id, true)).rejects.toThrow(/Only staff/);
  });
});

describe("files", () => {
  it("open only for people who can see the message", async () => {
    const canOpen = async (user: string) =>
      (await queryAs(db, user, "select 1 from storage.objects where name in (select path from attachments)")).rows.length;
    expect(await canOpen(people.customer)).toBeGreaterThan(0);
    expect(await canOpen(people.agent)).toBeGreaterThan(0);
    for (const user of [people.customer2, people.outsiderAdmin]) {
      expect((await queryAs(db, user, "select 1 from storage.objects")).rows).toEqual([]);
    }
  });

  it("can be uploaded only into your own folder in your own company", async () => {
    await expect(upload(people.customer, `${a}/${people.agent}/x`)).rejects.toThrow(/row-level security/);
    await expect(upload(people.customer, `${b}/${people.customer}/x`)).rejects.toThrow(/row-level security/);
  });

  it("cannot be taken from someone else, invented, or used twice", async () => {
    const path = `${a}/${people.customer}/${crypto.randomUUID()}`;
    await upload(people.customer, path);
    await expect(reply(people.customer2, (await createTicket(people.customer2, a)).id, false, [{ path, name: "x" }]))
      .rejects.toThrow(/not uploaded correctly/);
    await expect(reply(people.customer, ticket.id, false, [{ path: `${a}/${people.customer}/missing`, name: "x" }]))
      .rejects.toThrow(/not uploaded correctly/);
    await reply(people.customer, ticket.id, false, [{ path, name: "x" }]);
    await expect(reply(people.customer, ticket.id, false, [{ path, name: "x" }])).rejects.toThrow(/duplicate key/);
  });
});

describe("the life of a ticket", () => {
  it("counts from 1 in each company", async () => {
    expect((await createTicket(people.outsiderCustomer, b)).number).toBe(1);
    expect((await createTicket(people.outsiderCustomer, b)).number).toBe(2);
    expect((await createTicket(people.customer, a)).number).toBe(ticket.number + 1);
  });

  it("moves between the customer and the staff with each reply", async () => {
    await reply(people.customer, ticket.id);
    expect((await read(ticket.id)).status).toBe("new"); // still no answer
    await reply(people.agent, ticket.id);
    expect(await read(ticket.id)).toMatchObject({ status: "waiting", assigned_to: people.agent });
    await reply(people.customer, ticket.id);
    expect((await read(ticket.id)).status).toBe("open");
    await reply(people.agent2, ticket.id); // helping out does not take it over
    expect((await read(ticket.id)).assigned_to).toBe(people.agent);
  });

  it("opens again when the customer replies to a solved ticket", async () => {
    await setStatus(people.agent, ticket.id, "solved");
    expect((await read(ticket.id)).solved_at).not.toBeNull();
    await reply(people.customer, ticket.id);
    expect(await read(ticket.id)).toMatchObject({ status: "open", solved_at: null });
  });

  it("takes no more replies once closed", async () => {
    await setStatus(people.agent, ticket.id, "closed");
    await expect(reply(people.customer, ticket.id)).rejects.toThrow(/closed/);
    await reply(people.agent, ticket.id, true); // notes are still allowed
  });

  it("only customers report problems, and only staff change the status", async () => {
    await expect(createTicket(people.agent, a)).rejects.toThrow(/Only customers/);
    await expect(setStatus(people.customer, ticket.id, "solved")).rejects.toThrow(/Ticket not found/);
  });
});

describe("assigning", () => {
  it("agents can take a free ticket, but not hand it over or grab another's", async () => {
    await expect(assign(people.agent, ticket.id, people.agent2)).rejects.toThrow(/Only team leaders/);
    await assign(people.agent, ticket.id, people.agent);
    await expect(assign(people.agent2, ticket.id, people.agent2)).rejects.toThrow(/Only team leaders/);
    await expect(assign(people.agent, ticket.id, null)).rejects.toThrow(/Only team leaders/);
  });

  it("team leaders can move a ticket, but only to staff of the same company", async () => {
    await assign(people.leader, ticket.id, people.agent2);
    expect((await read(ticket.id)).assigned_to).toBe(people.agent2);
    for (const user of [people.customer, people.outsiderAdmin]) {
      await expect(assign(people.leader, ticket.id, user)).rejects.toThrow(/cannot take tickets/);
    }
  });
});

describe("audit log", () => {
  it("records status and assignment changes, but not every message", async () => {
    await reply(people.customer, ticket.id); // nothing to record
    await assign(people.leader, ticket.id, people.agent);
    await setStatus(people.agent, ticket.id, "solved");
    const { rows } = await db.query<{ action: string; actor_id: string }>(
      "select action, actor_id from audit_log where record_id = $1 order by id", [ticket.id]);
    expect(rows).toEqual([
      { action: "INSERT", actor_id: people.customer },
      { action: "UPDATE", actor_id: people.leader },
      { action: "UPDATE", actor_id: people.agent },
    ]);
  });
});
