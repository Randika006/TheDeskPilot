import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs, queryAsServer } from "./test-database";

// Fixes from checking the project against the brief:
// supabase/migrations/20261223090000_review_fixes.sql
let db: PGlite;
let company: string;
let admin: string, leader: string, customer: string;
let agents: string[];

async function addMember(companyId: string, role: string, name: string) {
  const id = await addUser(db, `${name}-${crypto.randomUUID()}@example.test`);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [companyId, id, role, name]);
  return id;
}

const category = async (name: string) =>
  (await db.query<{ id: string }>("select id from categories where company_id = $1 and name = $2", [company, name])).rows[0].id;
const BILL = "Bill or payment";
const QUESTION = "Question";

async function report(categoryName = QUESTION): Promise<string> {
  const { rows } = await queryAs<{ number: number }>(db, customer,
    "select public.create_ticket($1, 'A problem', 'Please help', '[]', $2) as number", [company, await category(categoryName)]);
  return (await db.query<{ id: string }>("select id from tickets where company_id = $1 and number = $2", [company, rows[0].number])).rows[0].id;
}
const ownerOf = async (id: string) =>
  (await db.query<{ assigned_to: string }>("select assigned_to from tickets where id = $1", [id])).rows[0].assigned_to;
const giveTo = (id: string, user: string) => db.query("update tickets set assigned_to = $1 where id = $2", [user, id]);
const setCategory = async (id: string, name: string) =>
  queryAs(db, leader, "select public.set_ticket_details($1, $2, 'medium')", [id, await category(name)]);
const handles = async (name: string, agentIds: string[]) =>
  queryAs(db, admin, "select public.save_category($1, $2, $3, 'medium', true, $4)", [company, await category(name), name, agentIds]);
const setStatus = (user: string, id: string, status: string) =>
  queryAs(db, user, "select public.set_ticket_status($1, $2)", [id, status]);

beforeAll(async () => {
  db = await createTestDatabase();
}, 30_000);

beforeEach(async () => {
  company = (await db.query<{ id: string }>("insert into companies (name, slug) values ('Test Ltd', $1) returning id",
    [`test-${crypto.randomUUID().slice(0, 8)}`])).rows[0].id;
  admin = await addMember(company, "admin", "admin");
  leader = await addMember(company, "team_leader", "leader");
  agents = [];
  for (const name of ["agent1", "agent2", "agent3"]) agents.push(await addMember(company, "agent", name));
  customer = await addMember(company, "customer", "customer");
});

describe("changing the category", () => {
  it("moves the ticket to an agent who handles the new category", async () => {
    await handles(BILL, [agents[2]]);
    const ticket = await report(QUESTION);
    await giveTo(ticket, agents[0]);
    await setCategory(ticket, BILL);
    expect(await ownerOf(ticket)).toBe(agents[2]);
  });

  it("keeps the agent if they handle it, if nobody does, or if the customer has an answer", async () => {
    await handles(BILL, [agents[0], agents[2]]);
    const handled = await report(QUESTION);
    await giveTo(handled, agents[0]);
    await setCategory(handled, BILL);
    expect(await ownerOf(handled)).toBe(agents[0]);

    const nobody = await report(BILL);
    await giveTo(nobody, agents[1]);
    await setCategory(nobody, QUESTION); // no agent handles questions
    expect(await ownerOf(nobody)).toBe(agents[1]);

    const answered = await report(QUESTION);
    await giveTo(answered, agents[1]);
    await queryAs(db, agents[1], "select public.add_message($1, 'Hello', false)", [answered]);
    await setCategory(answered, BILL);
    expect(await ownerOf(answered)).toBe(agents[1]);
  });

  it("doesn't move it to an agent who is away", async () => {
    await handles(BILL, [agents[2]]);
    await queryAs(db, agents[2], "select public.set_availability($1, false)", [company]);
    const ticket = await report(QUESTION);
    await giveTo(ticket, agents[0]);
    await setCategory(ticket, BILL);
    expect(await ownerOf(ticket)).toBe(agents[0]);
  });
});

describe("reports", () => {
  it("show how fast each agent solves, and low ratings by category", async () => {
    const ticket = await report(BILL);
    await giveTo(ticket, agents[0]);
    await setStatus(agents[0], ticket, "solved");
    await queryAs(db, customer, "select public.rate_ticket($1, 1, '')", [ticket]);

    const { rows } = await queryAs<{ report: {
      agents: { name: string; solve_minutes: number | null }[];
      categories: { name: string; low_ratings: number }[];
    } }>(db, leader, "select public.report($1, 30) as report", [company]);
    const agent = rows[0].report.agents.find((row) => row.name === "agent1");
    expect(agent?.solve_minutes).not.toBeNull();
    expect(rows[0].report.categories.find((row) => row.name === BILL)?.low_ratings).toBe(1);
  });
});

describe("the email when a ticket is solved", () => {
  const start = async (user: string, id: string) =>
    (await queryAs(db, user, "select * from public.start_solved_email($1)", [id])).rows;

  it("goes once for each time the ticket is solved, and only when it is solved", async () => {
    const ticket = await report();
    expect(await start(agents[0], ticket)).toEqual([]); // not solved yet
    await setStatus(agents[0], ticket, "solved");
    expect(await start(agents[0], ticket)).toHaveLength(1);
    expect(await start(agents[0], ticket)).toEqual([]); // already sent

    await queryAs(db, customer, "select public.add_message($1, 'Still broken', false)", [ticket]); // opens it again
    await setStatus(agents[0], ticket, "solved");
    expect(await start(agents[0], ticket)).toHaveLength(1);
  });

  it("can't be started by the customer or by another company", async () => {
    const ticket = await report();
    await setStatus(agents[0], ticket, "solved");
    const otherCompany = (await db.query<{ id: string }>("insert into companies (name, slug) values ('Other', $1) returning id",
      [`other-${crypto.randomUUID().slice(0, 8)}`])).rows[0].id;
    const outsider = await addMember(otherCompany, "admin", "outsider");
    for (const user of [customer, outsider]) await expect(start(user, ticket)).rejects.toThrow(/Ticket not found/);
    await expect(queryAs(db, null, "select * from public.start_solved_email($1)", [ticket])).rejects.toThrow(/permission denied/);
  });
});

describe("translating a message", () => {
  it("is logged as its own AI feature", async () => {
    await queryAsServer(db, "select public.ai_log($1, 'translate', 'test-model', 10, 5, 100, null)", [company]);
    const { rows } = await db.query("select feature from ai_calls where company_id = $1", [company]);
    expect(rows).toEqual([{ feature: "translate" }]);
  });
});
