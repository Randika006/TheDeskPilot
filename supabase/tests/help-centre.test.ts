import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

let db: PGlite;
let alpha: string;
let admin: string, agent: string, customer: string;

const read = async (user: string | null, slug = "alpha") =>
  (await queryAs<{ title: string }>(db, user, "select title from public.get_help_articles($1)", [slug])).rows.map((row) => row.title);

beforeAll(async () => {
  db = await createTestDatabase();
  const ids: Record<string, string> = {};
  for (const slug of ["alpha", "beta"]) {
    const id = (await db.query<{ id: string }>("insert into companies (name, slug) values ($1, $1) returning id", [slug])).rows[0].id;
    await db.query(`insert into articles (company_id, title, body, is_public)
      values ($1, $2 || ' public', 'The answer.', true), ($1, $2 || ' secret', 'Only for staff.', false)`, [id, slug]);
    ids[slug] = id;
  }
  alpha = ids.alpha;
  const add = async (role: string) => {
    const id = await addUser(db, `${role}@example.test`);
    await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, 'Name')", [alpha, id, role]);
    return id;
  };
  [admin, agent, customer] = [await add("admin"), await add("agent"), await add("customer")];
});

it("shows only the public articles of that company, to everybody", async () => {
  for (const user of [null, customer, agent]) {
    expect(await read(user)).toEqual(["alpha public"]);
    expect(await read(user, "beta")).toEqual(["beta public"]);
  }
  expect(await read(null, "nobody")).toEqual([]);
});

it("keeps the table itself closed to visitors and customers", async () => {
  await expect(queryAs(db, null, "select * from articles")).rejects.toThrow(/permission denied/);
  expect((await queryAs(db, customer, "select * from articles")).rows).toEqual([]);
});

it("keeps a new article private until an admin publishes it", async () => {
  await queryAs(db, admin, "insert into articles (company_id, title, body) values ($1, 'New one', 'Text for the staff.')", [alpha]);
  expect(await read(null)).not.toContain("New one");

  expect((await queryAs(db, agent, "update articles set is_public = true where title = 'New one'")).affectedRows).toBe(0);
  await queryAs(db, admin, "update articles set is_public = true where title = 'New one'");
  expect(await read(null)).toContain("New one");
});
