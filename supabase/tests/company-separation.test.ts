import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { isValidCompanySlug, RESERVED_NAMES } from "@/lib/company-address";
import { addUser, createTestDatabase, queryAs } from "./test-database";

// Two companies, A and B. Each has an admin, an agent and a customer.
let db: PGlite;
const a = { company: "", admin: "", agent: "", customer: "" };
const b = { company: "", admin: "", agent: "", customer: "" };

const TABLES = ["companies", "memberships", "invitations", "audit_log"];

async function createCompany(target: typeof a, slug: string) {
  target.admin = await addUser(db, `admin@${slug}.test`);
  target.agent = await addUser(db, `agent@${slug}.test`);
  target.customer = await addUser(db, `customer@${slug}.test`);

  const created = await queryAs<{ id: string }>(
    db, target.admin, "select public.create_company($1, $2, 'Admin') as id", [`Company ${slug}`, slug],
  );
  target.company = created.rows[0].id;
  await invite(target, `agent@${slug}.test`, "agent");
  await accept(target.agent, target.company);
  await queryAs(db, target.customer, "select public.join_as_customer($1, 'Customer')", [target.company]);
  await invite(target, `waiting@${slug}.test`, "agent"); // stays open
}

const invite = (c: typeof a, email: string, role: string, by = c.admin) =>
  queryAs(db, by, "insert into invitations (company_id, email, role, invited_by) values ($1, $2, $3, $4)",
    [c.company, email, role, by]);

const accept = (user: string, company: string) =>
  queryAs(db, user, "select public.accept_invitation($1, 'Staff')", [company]);

const roleOf = async (user: string, company: string) =>
  (await db.query<{ role: string; is_active: boolean }>(
    "select role, is_active from memberships where user_id = $1 and company_id = $2", [user, company],
  )).rows[0];

beforeAll(async () => {
  db = await createTestDatabase();
  await createCompany(a, "alpha");
  await createCompany(b, "beta");
}, 30_000);

describe("one company can never see another company", () => {
  it.each(TABLES)("nobody in company A can read company B's %s", async (table) => {
    const column = table === "companies" ? "id" : "company_id";
    const all = await db.query(`select 1 from ${table} where ${column} = $1`, [b.company]);
    expect(all.rows.length).toBeGreaterThan(0); // there is something to steal

    for (const user of [a.admin, a.agent, a.customer]) {
      const seen = await queryAs(db, user, `select 1 from ${table} where ${column} = $1`, [b.company]);
      expect(seen.rows).toEqual([]);
    }
  });

  it("company A's admin sees their own data", async () => {
    for (const table of TABLES) {
      const seen = await queryAs(db, a.admin, `select 1 from ${table}`);
      expect(seen.rows.length, table).toBeGreaterThan(0);
    }
  });

  it("company A's admin cannot change company B", async () => {
    const rename = await queryAs(db, a.admin, "update companies set name = 'Hacked' where id = $1", [b.company]);
    const promote = await queryAs(db, a.admin, "update memberships set role = 'admin' where company_id = $1", [b.company]);
    const cancel = await queryAs(db, a.admin, "delete from invitations where company_id = $1", [b.company]);
    expect([rename.affectedRows, promote.affectedRows, cancel.affectedRows]).toEqual([0, 0, 0]);
    await expect(invite(b, "spy@alpha.test", "admin", a.admin)).rejects.toThrow(/row-level security/);
  });

  it("nobody can move a person into another company", async () => {
    await expect(
      queryAs(db, a.admin, "update memberships set company_id = $1 where user_id = $2", [b.company, a.agent]),
    ).rejects.toThrow(/permission denied/);
  });

  it("a person in both companies has a separate role in each", async () => {
    const both = await addUser(db, "both@example.test");
    await queryAs(db, both, "select public.join_as_customer($1, 'Both')", [a.company]);
    await invite(b, "both@example.test", "agent");
    await accept(both, b.company);
    const seen = await queryAs<{ company_id: string }>(db, both, "select company_id from memberships");
    // Everyone in B, where they are staff. Only themselves in A, where they are a customer.
    expect(seen.rows.filter((r) => r.company_id === a.company)).toHaveLength(1);
    expect(seen.rows.filter((r) => r.company_id === b.company).length).toBeGreaterThan(1);
  });
});

describe("visitors who are not signed in", () => {
  it.each(TABLES)("cannot read %s", async (table) => {
    await expect(queryAs(db, null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });

  it("can look up only a company's public name and whether it is paused", async () => {
    const found = await queryAs(db, null, "select * from public.get_company('alpha')");
    expect(found.rows).toEqual([{ id: a.company, name: "Company alpha", slug: "alpha", is_paused: false }]);
  });

  it("cannot create or join a company", async () => {
    await expect(queryAs(db, null, "select public.create_company('X Ltd', 'xltd', 'X')")).rejects.toThrow(/permission denied/);
    await expect(queryAs(db, null, "select public.join_as_customer($1, 'X')", [a.company])).rejects.toThrow(/permission denied/);
  });
});

describe("roles", () => {
  it("agents and customers cannot give themselves a better role", async () => {
    for (const user of [a.agent, a.customer]) {
      const result = await queryAs(db, user, "update memberships set role = 'admin' where user_id = $1", [user]);
      expect(result.affectedRows).toBe(0);
    }
    await expect(
      queryAs(db, a.customer, "insert into memberships (company_id, user_id, role, full_name) values ($1, $2, 'admin', 'X')",
        [b.company, a.customer]),
    ).rejects.toThrow(/permission denied/);
  });

  it("only admins read invitations and the audit log", async () => {
    for (const user of [a.agent, a.customer]) {
      for (const table of ["invitations", "audit_log"]) {
        expect((await queryAs(db, user, `select 1 from ${table}`)).rows).toEqual([]);
      }
    }
  });

  it("customers see only themselves", async () => {
    const seen = await queryAs(db, a.customer, "select user_id from memberships");
    expect(seen.rows).toEqual([{ user_id: a.customer }]);
  });

  it("a company always keeps one admin", async () => {
    await expect(
      queryAs(db, a.admin, "update memberships set role = 'agent' where user_id = $1", [a.admin]),
    ).rejects.toThrow(/at least one admin/);
    await expect(
      queryAs(db, a.admin, "update memberships set is_active = false where user_id = $1", [a.admin]),
    ).rejects.toThrow(/at least one admin/);
  });

  it("a deactivated person loses access and cannot let themselves back in", async () => {
    const leaver = await addUser(db, "leaver@alpha.test");
    await invite(a, "leaver@alpha.test", "agent");
    await accept(leaver, a.company);
    await queryAs(db, a.admin, "update memberships set is_active = false where user_id = $1", [leaver]);
    await queryAs(db, leaver, "select public.join_as_customer($1, 'Leaver')", [a.company]);

    expect(await roleOf(leaver, a.company)).toEqual({ role: "agent", is_active: false });
    for (const table of TABLES) {
      expect((await queryAs(db, leaver, `select 1 from ${table}`)).rows, table).toEqual([]);
    }
  });
});

describe("invitations", () => {
  it("work only for the invited, confirmed email address", async () => {
    await invite(a, "new@alpha.test", "team_leader");
    const stranger = await addUser(db, "stranger@example.test");
    await expect(accept(stranger, a.company)).rejects.toThrow(/No open invitation/);

    const unconfirmed = await addUser(db, "new@alpha.test", false);
    const invitedRole = async (user: string) =>
      (await queryAs<{ role: string | null }>(db, user, "select public.my_invitation($1) as role", [a.company])).rows[0].role;
    expect(await invitedRole(stranger)).toBeNull();
    expect(await invitedRole(unconfirmed)).toBeNull();
    await expect(accept(unconfirmed, a.company)).rejects.toThrow(/No open invitation/);

    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [unconfirmed]);
    expect(await invitedRole(unconfirmed)).toBe("team_leader");
    await accept(unconfirmed, a.company);
    expect((await roleOf(unconfirmed, a.company)).role).toBe("team_leader");
    await expect(accept(unconfirmed, a.company)).rejects.toThrow(/No open invitation/); // used once
  });

  it("stop working after they expire", async () => {
    const late = await addUser(db, "late@alpha.test");
    await invite(a, "late@alpha.test", "agent");
    await db.query("update invitations set expires_at = now() - interval '1 minute' where email = 'late@alpha.test'");
    await expect(accept(late, a.company)).rejects.toThrow(/No open invitation/);
  });
});

describe("audit log", () => {
  it("records who changed what", async () => {
    await queryAs(db, a.admin, "update companies set name = 'Alpha Telecom' where id = $1", [a.company]);
    const log = await queryAs(db, a.admin,
      `select actor_id, action, old_data ->> 'name' as before, new_data ->> 'name' as after
       from audit_log where table_name = 'companies' order by id desc limit 1`);
    expect(log.rows).toEqual([{ actor_id: a.admin, action: "UPDATE", before: "Company alpha", after: "Alpha Telecom" }]);
  });

  it("cannot be changed by anyone, even the database owner", async () => {
    await expect(queryAs(db, a.admin, "delete from audit_log")).rejects.toThrow(/permission denied/);
    await expect(db.query("delete from audit_log")).rejects.toThrow(/cannot be changed/);
    await expect(db.query("update audit_log set actor_id = null")).rejects.toThrow(/cannot be changed/);
  });
});

describe("whole database", () => {
  // Protects future tables too: this fails if someone forgets the rules on a new one.
  it("has row level security switched on for every table", async () => {
    const open = await db.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity",
    );
    expect(open.rows).toEqual([]);
  });

  it("uses the same address rules as the website", async () => {
    for (const slug of [...RESERVED_NAMES, "ab", "-abc", "abc-", "ABC", "a.b", "good-name", "a".repeat(40), "a".repeat(41)]) {
      const user = await addUser(db, `${crypto.randomUUID()}@example.test`);
      const allowed = await queryAs(db, user, "select public.create_company('Test Ltd', $1, 'T')", [slug])
        .then(() => true, () => false);
      expect(allowed, slug).toBe(isValidCompanySlug(slug));
    }
  });
});
