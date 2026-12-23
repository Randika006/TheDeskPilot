import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

let db: PGlite;
let alpha: string, beta: string;
const people: Record<string, string> = {}; // for example "alpha admin"

beforeAll(async () => {
  db = await createTestDatabase();
  const ids: string[] = [];
  for (const slug of ["alpha", "beta"]) {
    const id = (await db.query<{ id: string }>("insert into companies (name, slug) values ($1, $1) returning id", [slug])).rows[0].id;
    for (const role of ["admin", "team_leader", "agent", "customer"]) {
      const user = await addUser(db, `${role}@${slug}.test`);
      await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [id, user, role, `${slug} ${role}`]);
      people[`${slug} ${role}`] = user;
    }
    ids.push(id);
  }
  [alpha, beta] = ids;

  // Alpha: one ticket with the agent that is late, one that nobody has, one solved and rated.
  for (const title of ["Late one", "Free one", "Solved one"]) {
    await queryAs(db, people["alpha customer"], "select create_ticket($1, $2, 'Text')", [alpha, title]);
  }
  await db.exec(`
    update tickets set assigned_to = null where subject = 'Free one';
    update tickets set reply_due_at = now() - interval '1 hour' where subject = 'Late one';
  `);
  const solved = (await db.query<{ id: string }>("select id from tickets where subject = 'Solved one'")).rows[0].id;
  await queryAs(db, people["alpha agent"], "select add_message($1, 'Done')", [solved]);
  await queryAs(db, people["alpha agent"], "select set_ticket_status($1, 'solved')", [solved]);
  await queryAs(db, people["alpha customer"], "select rate_ticket($1, 4, 'Good')", [solved]);
  await queryAs(db, people["beta customer"], "select create_ticket($1, 'Of beta', 'Text')", [beta]);
});

it("counts only the tickets of this company", async () => {
  for (const role of ["alpha admin", "alpha team_leader"]) {
    const { d } = (await queryAs<{ d: object }>(db, people[role], "select dashboard($1) as d", [alpha])).rows[0];
    expect(d).toMatchObject({
      reply: 2, overdue: 1, unassigned: 1, new_today: 3, solved_today: 1, stars: 4,
      team: [{ name: "alpha agent", is_available: true, tickets: 1 }],
      ratings: [{ stars: 4, comment: "Good", number: 3, subject: "Solved one" }],
    });
  }
});

it("works for a company without tickets", async () => {
  const user = await addUser(db, "new@example.test");
  const id = (await queryAs<{ id: string }>(db, user, "select create_company('New', 'new-one', 'New') as id")).rows[0].id;
  const { d } = (await queryAs<{ d: object }>(db, user, "select dashboard($1) as d", [id])).rows[0];
  expect(d).toMatchObject({ reply: 0, overdue: 0, first_reply_minutes: null, stars: null, team: [], ratings: [] });
});

it("refuses the overview to agents, customers and other companies", async () => {
  for (const role of ["alpha agent", "alpha customer", "beta admin"]) {
    await expect(queryAs(db, people[role], "select dashboard($1)", [alpha])).rejects.toThrow(/Only team leaders and admins/);
  }
  await expect(queryAs(db, null, "select dashboard($1)", [alpha])).rejects.toThrow(/permission denied/);
});

it("shows customers with their email to the admin only", async () => {
  const list = async (role: string, search = "") =>
    (await queryAs(db, people[role], "select full_name, email, tickets from get_customers($1, $2, 1)", [alpha, search])).rows;
  const customer = { full_name: "alpha customer", email: "customer@alpha.test", tickets: 3 };
  expect(await list("alpha admin")).toEqual([customer]);
  expect(await list("alpha admin", " CUSTOMER@alpha ")).toEqual([customer]);
  expect(await list("alpha admin", "%")).toEqual([]);
  for (const role of ["alpha team_leader", "alpha agent", "alpha customer", "beta admin"]) {
    await expect(list(role)).rejects.toThrow(/Only admins/);
  }
});

it("lists a person's own companies, without the ones that blocked them", async () => {
  const user = people["alpha admin"];
  await queryAs(db, user, "select join_as_customer($1, 'Name')", [beta]);
  const mine = async () => (await queryAs(db, user, "select name, role, is_paused from my_companies()")).rows;
  expect(await mine()).toEqual([
    { name: "alpha", role: "admin", is_paused: false }, { name: "beta", role: "customer", is_paused: false },
  ]);
  await queryAs(db, people["beta admin"], "update memberships set is_active = false where user_id = $1", [user]);
  expect(await mine()).toHaveLength(1);
  await expect(queryAs(db, null, "select * from my_companies()")).rejects.toThrow(/permission denied/);
});

it("gives the usual first reply time once staff have answered", async () => {
  const { d } = (await queryAs<{ d: { first_reply_minutes: number | null } }>(db, people["alpha admin"], "select dashboard($1) as d", [alpha])).rows[0];
  expect(d.first_reply_minutes).not.toBeNull();
});

it("refuses the customer list to visitors", async () => {
  await expect(queryAs(db, null, "select * from get_customers($1, '', 1)", [alpha])).rejects.toThrow(/permission denied/);
});

it("shows 50 customers on a page, and one more to say that there is another page", async () => {
  const id = (await db.query<{ id: string }>("insert into companies (name, slug) values ('Many', 'many-co') returning id")).rows[0].id;
  const admin = await addUser(db, "admin@many.test");
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, 'admin', 'Admin')", [id, admin]);
  for (let i = 0; i < 55; i++) {
    const user = await addUser(db, `c${i}@many.test`);
    await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, 'customer', $3)", [id, user, `Customer ${i}`]);
  }
  const count = async (page: number) => (await queryAs(db, admin, "select id from get_customers($1, '', $2)", [id, page])).rows.length;
  expect([await count(1), await count(2), await count(3), await count(2147483647)]).toEqual([51, 5, 0, 0]);
});

it("shows a blocked customer as blocked", async () => {
  await queryAs(db, people["alpha admin"], "update memberships set is_active = false where user_id = $1 and company_id = $2", [people["alpha customer"], alpha]);
  const rows = (await queryAs(db, people["alpha admin"], "select is_active from get_customers($1, '', 1)", [alpha])).rows;
  expect(rows).toEqual([{ is_active: false }]);
});
