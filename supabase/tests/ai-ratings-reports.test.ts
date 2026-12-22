import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs, queryAsServer } from "./test-database";

// Every test gets its own new company.
let db: PGlite;
let company: string;
let admin: string, leader: string, agent: string, agent2: string, customer: string;
let categories: Record<string, string>;

async function addMember(companyId: string, role: string, name: string) {
  const id = await addUser(db, `${name}-${crypto.randomUUID()}@example.test`);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [companyId, id, role, name]);
  return id;
}

const addCompany = async () =>
  (await db.query<{ id: string }>("insert into companies (name, slug) values ('Test Ltd', $1) returning id",
    [`test-${crypto.randomUUID().slice(0, 8)}`])).rows[0].id;

type Ticket = { id: string; status: string; priority: string; category_id: string; assigned_to: string; late_replies: number };
const read = async (id: string) => (await db.query<Ticket>("select * from tickets where id = $1", [id])).rows[0];

async function report(category: string, by = customer): Promise<Ticket> {
  const { rows } = await queryAs<{ number: number }>(db, by,
    "select public.create_ticket($1, 'A problem', 'Please help', '[]', $2) as number", [company, categories[category]]);
  return (await db.query<Ticket>("select * from tickets where company_id = $1 and number = $2", [company, rows[0].number])).rows[0];
}

const triage = (id: string, categoryId: string | null, priority: string, mood = "calm") =>
  queryAsServer(db, "select public.ai_save_triage($1, $2, $3, $4, 'Sinhala', 'Translated', 'Because', 'test-model')",
    [id, categoryId, priority, mood]);
const reply = (user: string, id: string) => queryAs(db, user, "select public.add_message($1, 'Hello')", [id]);
const setStatus = (user: string, id: string, status: string) => queryAs(db, user, "select public.set_ticket_status($1, $2)", [id, status]);
const rate = (user: string, id: string, stars: number, comment = "") =>
  queryAs(db, user, "select public.rate_ticket($1, $2, $3)", [id, stars, comment]);
const getReport = async (user: string, days = 7) =>
  (await queryAs<{ report: Record<string, never> }>(db, user, "select public.report($1, $2) as report", [company, days])).rows[0].report as unknown as {
    tickets: number; solved: number; late: number; stars: string | null; ratings: number;
    first_reply_minutes: number | null; solve_minutes: number | null;
    days: { day: string; tickets: number }[];
    agents: { name: string; tickets: number; solved: number; stars: number | null }[];
    categories: { name: string; tickets: number; unhappy: number; angry: number }[];
    ai: Record<string, number>;
  };

beforeAll(async () => {
  db = await createTestDatabase();
}, 30_000);

beforeEach(async () => {
  company = await addCompany();
  admin = await addMember(company, "admin", "admin");
  leader = await addMember(company, "team_leader", "leader");
  agent = await addMember(company, "agent", "agent");
  agent2 = await addMember(company, "agent", "agent2");
  customer = await addMember(company, "customer", "customer");
  const { rows } = await db.query<{ id: string; name: string }>("select id, name from categories where company_id = $1", [company]);
  categories = Object.fromEntries(rows.map((row) => [row.name, row.id]));
});

describe("what the AI may change", () => {
  it("makes a ticket more urgent and corrects the category", async () => {
    const ticket = await report("Question"); // starts as low
    await triage(ticket.id, categories["Service not working"], "urgent");
    expect(await read(ticket.id)).toMatchObject({ priority: "urgent", category_id: categories["Service not working"] });
  });

  it("never makes a ticket less urgent, only suggests it", async () => {
    const ticket = await report("Service not working"); // starts as urgent
    await triage(ticket.id, categories["Service not working"], "low");
    expect((await read(ticket.id)).priority).toBe("urgent");
    const { rows } = await queryAs(db, agent, "select priority, applied_priority from ticket_ai where ticket_id = $1", [ticket.id]);
    expect(rows).toEqual([{ priority: "low", applied_priority: "urgent" }]);
  });

  it("keeps the customer's category if it is unsure or names another company's", async () => {
    const other = await addCompany();
    const foreign = (await db.query<{ id: string }>("select id from categories where company_id = $1 limit 1", [other])).rows[0].id;
    for (const wrong of [null, foreign]) {
      const ticket = await report("Question");
      await triage(ticket.id, wrong, "low");
      expect((await read(ticket.id)).category_id).toBe(categories["Question"]);
    }
  });

  it("changes nothing after a person has answered, or a second time", async () => {
    const answered = await report("Question");
    await reply(agent, answered.id);
    await triage(answered.id, categories["Bill or payment"], "urgent");
    expect(await read(answered.id)).toMatchObject({ priority: "low", category_id: categories["Question"] });

    const twice = await report("Question");
    await triage(twice.id, null, "low");
    await triage(twice.id, null, "urgent");
    expect((await read(twice.id)).priority).toBe("low");
  });

  it("moves the ticket to an agent who handles the new category", async () => {
    await queryAs(db, admin, "select public.save_category($1, $2, 'Bill or payment', 'medium', true, $3)", [company, categories["Bill or payment"], [agent2]]);
    await queryAs(db, admin, "select public.save_category($1, $2, 'Question', 'low', true, $3)", [company, categories["Question"], [agent]]);
    const ticket = await report("Question");
    expect(ticket.assigned_to).toBe(agent);
    await triage(ticket.id, categories["Bill or payment"], "medium");
    expect((await read(ticket.id)).assigned_to).toBe(agent2);
  });

  it("is written in the audit log as the system", async () => {
    const ticket = await report("Question");
    await triage(ticket.id, null, "high");
    const { rows } = await db.query("select actor_id, new_data ->> 'priority' as priority from audit_log where record_id = $1 order by id desc limit 1", [ticket.id]);
    expect(rows).toEqual([{ actor_id: null, priority: "high" }]);
  });
});

describe("who can see and do what", () => {
  it("customers never see what the AI thinks about them", async () => {
    const ticket = await report("Question");
    await triage(ticket.id, null, "low", "angry");
    expect((await queryAs(db, customer, "select 1 from ticket_ai")).rows).toEqual([]);
    expect((await queryAs(db, agent, "select mood from ticket_ai")).rows).toEqual([{ mood: "angry" }]);
  });

  it("nobody but our server can call the AI functions", async () => {
    const ticket = await report("Question");
    for (const user of [customer, admin, null]) {
      for (const sql of [
        `select public.ai_get_ticket('${ticket.id}')`,
        `select public.ai_save_triage('${ticket.id}', null, 'urgent', 'calm', 'x', null, 'x', 'x')`,
        `select public.ai_save_summary('${ticket.id}', 'x', 1)`,
        `select public.ai_save_draft('${ticket.id}', '${agent}')`,
        `select public.ai_allowed('${company}')`,
        `select public.ai_log('${company}', 'triage', 'x', 1, 1, 1, null)`,
      ]) await expect(queryAs(db, user, sql), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("only admins write articles, only staff read them, and nobody outside the company", async () => {
    const add = (user: string) => queryAs(db, user, "insert into articles (company_id, title, body) values ($1, 'Restart', 'Hold the button for ten seconds')", [company]);
    await add(admin);
    for (const user of [leader, agent, customer]) await expect(add(user)).rejects.toThrow(/row-level security/);
    expect((await queryAs(db, agent, "select 1 from articles")).rows).toHaveLength(1);

    const outsider = await addMember(await addCompany(), "admin", "outsider");
    for (const user of [customer, outsider]) {
      expect((await queryAs(db, user, "select 1 from articles")).rows).toEqual([]);
      expect((await queryAs(db, user, "delete from articles")).affectedRows).toBe(0);
    }
  });

  it("another company sees no AI results, ratings or reports", async () => {
    const ticket = await report("Question");
    await triage(ticket.id, null, "low");
    await setStatus(agent, ticket.id, "solved");
    await rate(customer, ticket.id, 5);
    const outsider = await addMember(await addCompany(), "admin", "outsider");
    for (const table of ["ticket_ai", "ratings"]) {
      expect((await queryAs(db, outsider, `select 1 from ${table}`)).rows, table).toEqual([]);
      await expect(queryAs(db, null, `select 1 from ${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(getReport(outsider)).rejects.toThrow(/Only team leaders/);
  });
});

describe("ratings", () => {
  it("only the customer can rate, once, after the ticket is solved", async () => {
    const ticket = await report("Question");
    await expect(rate(customer, ticket.id, 5)).rejects.toThrow(/solved tickets/);
    await setStatus(agent, ticket.id, "solved");

    const stranger = await addMember(company, "customer", "stranger");
    for (const user of [stranger, agent, admin]) await expect(rate(user, ticket.id, 1)).rejects.toThrow(/solved tickets/);
    for (const stars of [0, 6]) await expect(rate(customer, ticket.id, stars)).rejects.toThrow(/check constraint/);
    await rate(customer, ticket.id, 4, "  Quick  ");
    await expect(rate(customer, ticket.id, 1)).rejects.toThrow(/duplicate key/);

    expect((await queryAs(db, agent, "select stars, comment from ratings")).rows).toEqual([{ stars: 4, comment: "Quick" }]);
    expect((await queryAs(db, stranger, "select 1 from ratings")).rows).toEqual([]);
  });
});

describe("reports", () => {
  it("only team leaders and admins can open them", async () => {
    for (const user of [agent, customer]) await expect(getReport(user)).rejects.toThrow(/Only team leaders/);
    await getReport(leader);
  });

  it("works for a company with no tickets", async () => {
    expect(await getReport(admin)).toMatchObject({ tickets: 0, solved: 0, stars: null, agents: [], categories: [] });
  });

  it("counts correctly", async () => {
    await db.query("update memberships set is_available = false where user_id = $1", [agent2]);
    const [bill, bill2, question] = [await report("Bill or payment"), await report("Bill or payment"), await report("Question")];
    await triage(bill.id, null, "medium", "angry");
    await triage(bill2.id, null, "medium", "unhappy");
    await triage(question.id, null, "low", "calm");
    // Reported 60, 20 and 10 minutes ago. The first two were answered now.
    for (const [ticket, minutes] of [[bill, 60], [bill2, 20], [question, 10]] as const) {
      await db.query("update tickets set created_at = now() - make_interval(mins => $2) where id = $1", [ticket.id, minutes]);
    }
    await reply(agent, bill.id);
    await reply(agent, bill2.id);
    await setStatus(agent, bill.id, "solved");
    await rate(customer, bill.id, 2);
    await queryAs(db, agent, "select public.set_ticket_details($1, $2, 'high')", [bill2.id, categories["Bill or payment"]]); // a person corrects the AI

    const result = await getReport(leader);
    expect(result).toMatchObject({ tickets: 3, solved: 1, late: 0, ratings: 1 });
    expect(Number(result.stars)).toBe(2);
    expect(Math.round(result.first_reply_minutes!)).toBe(40); // halfway between 60 and 20
    expect(Math.round(result.solve_minutes!)).toBe(60);
    expect(result.days).toHaveLength(7);
    expect(result.days.reduce((sum, day) => sum + day.tickets, 0)).toBe(3);
    expect(result.agents).toMatchObject([{ name: "agent", tickets: 3, solved: 1 }]);
    expect(result.categories[0]).toMatchObject({ name: "Bill or payment", tickets: 2, unhappy: 2, angry: 1 }); // the unhappiest comes first
    expect(result.ai).toMatchObject({ sorted: 3, category_changed: 0, urgency_changed: 1 });
  });

  it("does not call it a correction when staff accept the AI's suggestion", async () => {
    const ticket = await report("Service not working"); // urgent
    await triage(ticket.id, categories["Question"], "low");
    const set = (priority: string) => queryAs(db, agent, "select public.set_ticket_details($1, $2, $3)", [ticket.id, categories["Question"], priority]);
    await set("low"); // agreed with the AI
    expect((await getReport(leader)).ai).toMatchObject({ category_changed: 0, urgency_changed: 0 });
    await set("high"); // chose something else
    expect((await getReport(leader)).ai).toMatchObject({ category_changed: 0, urgency_changed: 1 });
  });

  it("counts a reply after the deadline as late", async () => {
    const ticket = await report("Question");
    await db.query("update tickets set waiting_since = now() - interval '2 days', reply_due_at = now() - interval '1 day' where id = $1", [ticket.id]);
    expect((await getReport(leader)).late).toBe(1); // still waiting
    await reply(agent, ticket.id);
    expect((await read(ticket.id)).late_replies).toBe(1);
    expect((await getReport(leader)).late).toBe(1);
  });

  it("shows how often agents send the AI's draft unchanged", async () => {
    const ticket = await report("Question");
    const draft = async () => (await queryAsServer<{ id: string }>(db, "select public.ai_save_draft($1, $2) as id", [ticket.id, agent])).rows[0].id;
    const finish = (user: string, id: string, outcome: string) => queryAs(db, user, "select public.finish_draft($1, $2)", [id, outcome]);
    const [first, second] = [await draft(), await draft()];
    await draft(); // never sent
    await finish(agent, first, "unchanged");
    await finish(agent2, second, "unchanged"); // not theirs, so nothing happens
    await finish(agent, second, "edited");
    expect((await getReport(leader)).ai).toMatchObject({ drafts: 3, drafts_unchanged: 1, drafts_edited: 1 });
  });
});

describe("limits", () => {
  it("stops a customer after 30 reports in an hour", async () => {
    for (let i = 0; i < 30; i++) await report("Question");
    await expect(report("Question")).rejects.toThrow(/Too many/);
    const other = await addMember(company, "customer", "other");
    await report("Question", other); // others are not affected
  });

  it("stops the AI after 300 calls in an hour, for that company only", async () => {
    const allowed = async (id: string) => (await queryAsServer<{ ok: boolean }>(db, "select public.ai_allowed($1) as ok", [id])).rows[0].ok;
    expect(await allowed(company)).toBe(true);
    await db.query("insert into ai_calls (company_id, feature, model, milliseconds) select $1, 'triage', 'x', 1 from generate_series(1, 300)", [company]);
    expect(await allowed(company)).toBe(false);
    expect(await allowed(await addCompany())).toBe(true);
  });
});
