import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

const DEMO = readFileSync(path.resolve(__dirname, "../demo/demo-data.sql"), "utf8");
const people: Record<string, string> = {};
let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
});

const count = async (user: string, table: string) =>
  (await queryAs<{ n: number }>(db, people[user], `select count(*)::int as n from ${table}`)).rows[0].n;

describe("the demo data", () => {
  it("asks for the accounts first, and changes nothing without them", async () => {
    await expect(db.exec(DEMO)).rejects.toThrow("Create these accounts first");
    await db.exec("rollback");
    expect((await db.query("select 1 from companies")).rows).toHaveLength(0);
  });

  it("loads once, and refuses to load again", async () => {
    for (const name of ["admin", "leader", "agent1", "agent2", "customer1", "customer2", "customer3", "crafts-admin", "crafts-agent"]) {
      people[name] = await addUser(db, `${name}@demo.thedeskpilot.net`);
    }
    await db.exec(DEMO);
    await expect(db.exec(DEMO)).rejects.toThrow("already here");
    await db.exec("rollback");
  });

  it("keeps the two companies apart", async () => {
    expect(await count("admin", "tickets")).toBe(21);
    expect(await count("crafts-admin", "tickets")).toBe(3);
    expect(await count("customer2", "tickets")).toBeLessThan(21);
  });

  it("fits the rules: no wrong times, and a deadline only while a customer waits", async () => {
    const { rows } = await db.query(`
      select number from tickets where created_at > now() or solved_at > now()
        or (status in ('new', 'open')) <> (reply_due_at is not null) or reply_due_at < now()
      union all select 0 from messages where created_at > now()`);
    expect(rows).toEqual([]);
  });

  it("fills the reports", async () => {
    const { rows } = await queryAs<{ report: { tickets: number; late: number; ratings: number; agents: unknown[] } }>(
      db, people.leader, "select public.report(id, 30) as report from companies");
    expect(rows[0].report).toMatchObject({ tickets: 21, late: 3 });
    expect(rows[0].report.ratings).toBeGreaterThan(10);
    expect(rows[0].report.agents).toHaveLength(2);
  });
});
