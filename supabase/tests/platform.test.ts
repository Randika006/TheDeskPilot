import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs, queryAsServer } from "./test-database";

let db: PGlite;
let owner: string; // the superadmin
type Space = { id: string; admin: string; agent: string; customer: string; ticket: string };
let alpha: Space, beta: Space;

// Runs as the superadmin, after both login steps.
const asOwner = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => queryAs<T>(db, owner, sql, params, "aal2");
const pause = (id: string, on: boolean, reason: string | null = "Sending spam") =>
  asOwner("select platform_set_paused($1, $2, $3)", [id, on, reason]);

async function createSpace(slug: string): Promise<Space> {
  const id = (await db.query<{ id: string }>("insert into companies (name, slug) values ($1, $1) returning id", [slug])).rows[0].id;
  const add = async (role: string) => {
    const user = await addUser(db, `${role}@${slug}.test`);
    await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, $4)", [id, user, role, `${role} name`]);
    return user;
  };
  const [admin, agent, customer] = [await add("admin"), await add("agent"), await add("customer")];
  await queryAs(db, customer, "select create_ticket($1, 'SECRET TITLE', 'SECRET MESSAGE')", [id]);
  const ticket = (await db.query<{ id: string }>("select id from tickets where company_id = $1", [id])).rows[0].id;
  await db.query("insert into articles (company_id, title, body, is_public) values ($1, 'Public article', 'Some long text', true)", [id]);
  return { id, admin, agent, customer, ticket };
}

beforeAll(async () => {
  db = await createTestDatabase();
  owner = await addUser(db, "owner@deskpilot.test");
  await db.query("insert into platform_admins (user_id) values ($1)", [owner]);
  alpha = await createSpace("alpha");
  beta = await createSpace("beta");
});

describe("who gets in", () => {
  // Read from the database, so a new function can't be forgotten here.
  it("refuses every platform function to everybody else, and to a superadmin without the second step", async () => {
    const functions = (await db.query<{ name: string; args: string }>(`
      select proname as name, (select coalesce(string_agg('null::' || format_type(t, null), ', '), '') from unnest(proargtypes) t) as args
      from pg_proc where pronamespace = 'public'::regnamespace and proname like 'platform%' and proname <> 'platform_access'`)).rows;
    expect(functions.length).toBeGreaterThanOrEqual(6);

    for (const { name, args } of functions) {
      const sql = `select * from ${name}(${args})`;
      await expect(queryAs(db, null, sql), name).rejects.toThrow(/permission denied/);
      for (const user of [alpha.customer, alpha.agent, alpha.admin]) {
        await expect(queryAs(db, user, sql, [], "aal2"), name).rejects.toThrow(/Only for superadmins/);
      }
      await expect(queryAs(db, owner, sql, [], "aal1"), name).rejects.toThrow(/Only for superadmins/);
    }
  });

  it("tells the page what to show", async () => {
    const access = async (user: string, aal: "aal1" | "aal2") =>
      (await queryAs<{ platform_access: string }>(db, user, "select platform_access()", [], aal)).rows[0].platform_access;
    expect(await access(alpha.admin, "aal2")).toBe("none");
    expect(await access(owner, "aal1")).toBe("needs_code");
    expect(await access(owner, "aal2")).toBe("open");
  });

  it("lets nobody read the list of superadmins or add themselves", async () => {
    for (const user of [alpha.admin, owner]) {
      await expect(queryAs(db, user, "select * from platform_admins", [], "aal2")).rejects.toThrow(/permission denied/);
      await expect(queryAs(db, user, "insert into platform_admins (user_id) values ($1)", [user], "aal2")).rejects.toThrow(/permission denied/);
    }
  });

  it("lets nobody change or empty the list of superadmins", async () => {
    await expect(asOwner("update platform_admins set created_at = now()")).rejects.toThrow(/permission denied/);
    await expect(asOwner("delete from platform_admins")).rejects.toThrow(/permission denied/);
  });

  it("doesn't let a company admin pause or resume, or switch the AI", async () => {
    for (const change of ["paused_at = now()", "pause_reason = 'x'", "ai_enabled = false"]) {
      await expect(queryAs(db, alpha.admin, `update companies set ${change}`)).rejects.toThrow(/permission denied/);
    }
  });
});

describe("what a superadmin sees", () => {
  it("shows numbers and admins", async () => {
    const overview = (await asOwner<{ platform_overview: object }>("select platform_overview()")).rows[0].platform_overview;
    expect(overview).toMatchObject({ companies: 2, new_companies: 2, paused: 0, people: 6, tickets: 2, ai_calls: 0, emails_today: 0 });

    const found = (await asOwner("select * from platform_companies('ALPH', 1)")).rows;
    expect(found).toMatchObject([{ slug: "alpha", staff: 2, customers: 1, tickets: 1, is_paused: false, ai_enabled: true }]);

    const one = (await asOwner<{ c: object }>("select platform_company($1) as c", [alpha.id])).rows[0].c;
    expect(one).toMatchObject({ slug: "alpha", admins: [{ name: "admin name", email: "admin@alpha.test" }], tickets_ever: 1, ai_tokens: 0 });
  });

  it("never shows a customer, a title or a message", async () => {
    const all = JSON.stringify([
      (await asOwner("select platform_overview()")).rows,
      (await asOwner("select * from platform_companies('', 1)")).rows,
      (await asOwner("select platform_company($1)", [alpha.id])).rows,
      (await asOwner("select * from platform_history()")).rows,
    ]);
    expect(all).not.toMatch(/SECRET|customer name|customer@/);
  });

  it("gives no way into a company's own tables", async () => {
    for (const table of [
      "companies", "memberships", "invitations", "tickets", "messages", "attachments", "articles", "ratings", "ticket_ai",
      "audit_log", "alerts", "categories", "reply_rules", "agent_categories", "storage.objects",
    ]) {
      expect((await asOwner(`select * from ${table}`)).rows, table).toEqual([]);
    }
    await expect(asOwner("select add_message($1, 'Hello')", [alpha.ticket])).rejects.toThrow(/Ticket not found/);
    await expect(asOwner("select dashboard($1)", [alpha.id])).rejects.toThrow(/Only team leaders and admins/);
    await expect(asOwner("select * from get_customers($1, '', 1)", [alpha.id])).rejects.toThrow(/Only admins/);
  });
});

describe("pausing a company", () => {
  const isAllowed = async (id: string) =>
    (await queryAsServer<{ ai_allowed: boolean }>(db, "select ai_allowed($1)", [id])).rows[0].ai_allowed;
  const helpOf = async (slug: string) => (await queryAs(db, null, "select * from get_help_articles($1)", [slug])).rows.length;

  it("needs a reason", async () => {
    await expect(pause(alpha.id, true, " ")).rejects.toThrow(/Give a reason/);
    await expect(pause(crypto.randomUUID(), true)).rejects.toThrow(/Company not found/);
  });

  it("closes everything, for this company only", async () => {
    const invited = await addUser(db, "invited@example.test");
    const stranger = await addUser(db, "stranger@example.test");
    await queryAs(db, alpha.admin, "insert into invitations (company_id, email, role, invited_by) values ($1, 'invited@example.test', 'agent', $2)", [alpha.id, alpha.admin]);
    await pause(alpha.id, true);

    for (const user of [alpha.admin, alpha.agent, alpha.customer]) {
      for (const table of ["companies", "tickets", "messages", "attachments", "articles", "categories", "audit_log", "invitations", "alerts"]) {
        expect((await queryAs(db, user, `select * from ${table}`)).rows, table).toEqual([]);
      }
    }

    const refused: [string, string, unknown[]][] = [
      [alpha.customer, "select create_ticket($1, 'New title', 'Text')", [alpha.id]],
      [alpha.customer, "select add_message($1, 'Text')", [alpha.ticket]],
      [alpha.agent, "select add_message($1, 'Text')", [alpha.ticket]],
      [alpha.agent, "select set_ticket_status($1, 'solved')", [alpha.ticket]],
      [alpha.agent, "select set_availability($1, false)", [alpha.id]],
      [alpha.agent, "select set_my_name($1, 'New name')", [alpha.id]],
      [alpha.admin, "select report($1, 30)", [alpha.id]],
      [alpha.admin, "select dashboard($1)", [alpha.id]],
      [alpha.admin, "select save_reply_rules($1, 1, 1, 1, 1)", [alpha.id]],
      [stranger, "select join_as_customer($1, 'Stranger')", [alpha.id]],
      [invited, "select accept_invitation($1, 'Invited')", [alpha.id]],
      [alpha.customer, "insert into storage.objects (bucket_id, name) values ('attachments', $1 || '/' || $2 || '/file')", [alpha.id, alpha.customer]],
    ];
    for (const [user, sql, params] of refused) await expect(queryAs(db, user, sql, params), sql).rejects.toThrow();
    expect((await queryAs(db, invited, "select my_invitation($1) as role", [alpha.id])).rows).toEqual([{ role: null }]);
    expect((await queryAs(db, alpha.admin, "update companies set name = 'Changed'")).affectedRows).toBe(0);

    expect(await isAllowed(alpha.id)).toBe(false);
    expect(await helpOf("alpha")).toBe(0);
    expect((await queryAs(db, null, "select is_paused from get_company('alpha')")).rows).toEqual([{ is_paused: true }]);
    expect((await queryAs(db, alpha.admin, "select slug, is_paused from my_companies()")).rows).toEqual([{ slug: "alpha", is_paused: true }]);

    // The other company notices nothing.
    expect((await queryAs(db, beta.customer, "select * from messages")).rows).toHaveLength(1);
    await queryAs(db, beta.customer, "select add_message($1, 'More')", [beta.ticket]);
    expect(await isAllowed(beta.id)).toBe(true);
    expect(await helpOf("beta")).toBe(1);
  });

  it("doesn't stop the every-minute check for other companies", async () => {
    await db.query("alter table tickets disable trigger user");
    await db.query("update tickets set waiting_since = now() - interval '9 days', reply_due_at = now() - interval '8 days'");
    await db.query("alter table tickets enable trigger user");
    await db.query("select private.every_minute()");
    const levels = (await db.query("select c.slug, t.escalation_level as level from tickets t join companies c on c.id = t.company_id order by c.slug")).rows;
    expect(levels).toEqual([{ slug: "alpha", level: 0 }, { slug: "beta", level: 3 }]);
  });

  it("brings everything back, and both sides can read what happened", async () => {
    await pause(alpha.id, false);
    expect((await queryAs(db, alpha.customer, "select * from messages")).rows).toHaveLength(1);
    await queryAs(db, alpha.customer, "select add_message($1, 'We are back')", [alpha.ticket]);
    expect(await isAllowed(alpha.id)).toBe(true);
    await db.query("select private.every_minute()");
    expect((await db.query("select escalation_level from tickets where id = $1", [alpha.ticket])).rows).toEqual([{ escalation_level: 3 }]);

    const history = (await asOwner<{ actor: string; new_data: { pause_reason: string | null } }>("select * from platform_history($1)", [alpha.id])).rows;
    expect(history.map((row) => [row.actor, row.new_data.pause_reason])).toEqual([
      ["owner@deskpilot.test", null], ["owner@deskpilot.test", "Sending spam"],
    ]);
    expect((await asOwner("select * from platform_history($1)", [beta.id])).rows).toEqual([]);
    const own = await queryAs(db, alpha.admin, "select * from audit_log where table_name = 'companies' and action = 'UPDATE'");
    expect(own.rows).toHaveLength(2);
  });
});

it("switches the AI off for one company, and tickets still work", async () => {
  await asOwner("select platform_set_ai($1, false)", [alpha.id]);
  const allowed = await queryAsServer(db, "select ai_allowed($1) as alpha, ai_allowed($2) as beta", [alpha.id, beta.id]);
  expect(allowed.rows).toEqual([{ alpha: false, beta: true }]);
  await queryAs(db, alpha.customer, "select create_ticket($1, 'Without AI', 'Text')", [alpha.id]);
});

describe("what a pause needs", () => {
  it("refuses an empty decision, a bad reason and an unknown company", async () => {
    await expect(asOwner("select platform_set_paused($1, null, null)", [beta.id])).rejects.toThrow(/Say whether/);
    await expect(pause(beta.id, true, "x".repeat(301))).rejects.toThrow(/Give a reason/);
    await expect(pause(beta.id, true, "\n\n\n\n\n\n")).rejects.toThrow(/Give a reason/);
    await expect(asOwner("select platform_set_ai($1, false)", [crypto.randomUUID()])).rejects.toThrow(/Company not found/);
  });

  it("keeps the first pause time, and shows a new reason in the history", async () => {
    const pausedAt = async () =>
      (await db.query<{ paused_at: Date; pause_reason: string }>("select paused_at, pause_reason from companies where id = $1", [beta.id])).rows[0];
    await pause(beta.id, true);
    const first = (await pausedAt()).paused_at;
    await pause(beta.id, true, "Another reason");
    expect(await pausedAt()).toEqual({ paused_at: first, pause_reason: "Another reason" });
    const history = (await asOwner<{ new_data: { pause_reason: string } }>("select * from platform_history($1)", [beta.id])).rows;
    expect(history[0].new_data.pause_reason).toBe("Another reason");
    await pause(beta.id, false);
  });

  it("says when the every-minute check last worked", async () => {
    expect((await asOwner<{ t: string | null }>("select platform_last_check() as t")).rows[0].t).toBeNull();
    await db.exec(`
      insert into cron.job values (1, 'every-minute');
      insert into cron.job_run_details values (1, 'succeeded', '2026-12-23 10:00:00+00'), (1, 'failed', '2026-12-23 10:01:00+00');
    `);
    const { t } = (await asOwner<{ t: Date }>("select platform_last_check() as t")).rows[0];
    expect(new Date(t).toISOString()).toBe("2026-12-23T10:00:00.000Z");
  });
});

describe("a paused company refuses the other ways in too", () => {
  let solved: string, invitation: string, article: string;

  beforeAll(async () => {
    await asOwner("select platform_set_ai($1, true)", [alpha.id]);
    // A ticket with a photo that is solved, made while the company is open.
    const path = `${alpha.id}/${alpha.customer}/${crypto.randomUUID()}`;
    await queryAs(db, alpha.customer, `insert into storage.objects (bucket_id, name, metadata)
      values ('attachments', $1, '{"mimetype": "image/png", "size": 10}')`, [path]);
    await queryAs(db, alpha.customer, "select create_ticket($1, 'To be solved', 'Text', $2::jsonb)",
      [alpha.id, JSON.stringify([{ path, name: "photo.png" }])]);
    solved = (await db.query<{ id: string }>("select id from tickets where subject = 'To be solved'")).rows[0].id;
    await queryAs(db, alpha.agent, "select add_message($1, 'Done')", [solved]);
    await queryAs(db, alpha.agent, "select set_ticket_status($1, 'solved')", [solved]);
    invitation = (await db.query<{ id: string }>("select id from invitations where company_id = $1 and accepted_at is null", [alpha.id])).rows[0].id;
    article = (await db.query<{ id: string }>("select id from articles where company_id = $1", [alpha.id])).rows[0].id;
    expect((await queryAs(db, alpha.customer, "select name from storage.objects")).rows).toHaveLength(1);
    await pause(alpha.id, true);
  });

  it("refuses changes through functions and tables", async () => {
    const refused: [string, string, unknown[]][] = [
      [alpha.admin, "select assign_ticket($1, $2)", [solved, alpha.agent]],
      [alpha.agent, "select set_ticket_details($1, null, 'high')", [solved]],
      [alpha.admin, "select save_category($1, null, 'New one', 'low', true, '{}')", [alpha.id]],
      [alpha.customer, "select rate_ticket($1, 5, 'Good')", [solved]],
      [alpha.agent, "select * from start_reply_email($1)", [solved]],
      [alpha.admin, "select start_invitation_email($1)", [invitation]],
      [alpha.admin, "select * from get_customers($1, '', 1)", [alpha.id]],
      [alpha.admin, "insert into articles (company_id, title, body) values ($1, 'New title', 'A body of text')", [alpha.id]],
      [alpha.admin, "insert into invitations (company_id, email, role, invited_by) values ($1, 'new@example.test', 'agent', $2)", [alpha.id, alpha.admin]],
    ];
    for (const [user, sql, params] of refused) await expect(queryAs(db, user, sql, params), sql).rejects.toThrow();

    const unchanged: [string, unknown[]][] = [
      ["update articles set title = 'Changed title' where id = $1", [article]],
      ["delete from articles where id = $1", [article]],
      ["delete from invitations where id = $1", [invitation]],
      ["update memberships set is_active = false where user_id = $1", [alpha.customer]],
      ["update alerts set read_at = now()", []],
    ];
    for (const [sql, params] of unchanged) expect((await queryAs(db, alpha.admin, sql, params)).affectedRows, sql).toBe(0);
  });

  it("hides the files and keeps the AI away", async () => {
    expect((await queryAs(db, alpha.customer, "select name from storage.objects")).rows).toEqual([]);
    expect((await queryAsServer<{ t: unknown }>(db, "select ai_get_ticket($1) as t", [solved])).rows[0].t).toBeNull();
  });

  it("brings everything back when it opens again", async () => {
    await pause(alpha.id, false);
    expect((await queryAs(db, alpha.customer, "select name from storage.objects")).rows).toHaveLength(1);
    expect((await queryAs(db, null, "select is_paused from get_company('alpha')")).rows).toEqual([{ is_paused: false }]);
    expect((await queryAs(db, null, "select * from get_help_articles('alpha')")).rows.length).toBeGreaterThan(0);
  });
});

it("moves a company's clocks forward by the time it was paused", async () => {
  await queryAs(db, alpha.customer, "select create_ticket($1, 'Waiting one', 'Text')", [alpha.id]);
  const times = async () => (await db.query<{ due: Date; solved: Date }>(`
    select (select reply_due_at from tickets where subject = 'Waiting one') as due,
           (select solved_at from tickets where subject = 'To be solved') as solved`)).rows[0];
  const before = await times();

  await pause(alpha.id, true);
  await db.query("update companies set paused_at = paused_at - interval '2 hours' where id = $1", [alpha.id]);
  await pause(alpha.id, false);

  const after = await times();
  const hours = (a: Date, b: Date) => (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;
  expect(hours(before.due, after.due)).toBeCloseTo(2, 1);
  expect(hours(before.solved, after.solved)).toBeCloseTo(2, 1);
});
