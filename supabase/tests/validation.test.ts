import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs, queryAsServer } from "./test-database";

// The database checks every value itself, because anyone can call Supabase
// directly with the public key and skip our pages.

let db: PGlite;
let company: string, admin: string, customer: string, ticket: string;

const NEW_LINES = "\n\n\n";

beforeAll(async () => {
  db = await createTestDatabase();
  admin = await addUser(db, "admin@example.test");
  company = (await queryAs<{ id: string }>(db, admin, "select create_company('Acme', 'acme', 'Admin') as id")).rows[0].id;
  customer = await addUser(db, "customer@example.test");
  await queryAs(db, customer, "select join_as_customer($1, 'Customer')", [company]);
  await queryAs(db, customer, "select create_ticket($1, 'A real problem', 'It is broken.')", [company]);
  ticket = (await db.query<{ id: string }>("select id from tickets")).rows[0].id;
});

describe("text", () => {
  it("refuses names, titles and messages that are only empty space", async () => {
    const user = await addUser(db, "new@example.test");
    const refused: [string, string, unknown[]][] = [
      [user, "select create_company($1, 'blank-co', 'Name')", [NEW_LINES]],
      [user, "select create_company('Good name', 'blank-co2', $1)", ["\t"]],
      [user, "select join_as_customer($1, $2)", [company, "\n"]],
      [customer, "select set_my_name($1, $2)", [company, "\u00a0\u00a0"]],
      [customer, "select create_ticket($1, $2, 'Body')", [company, NEW_LINES]],
      [customer, "select add_message($1, $2)", [ticket, "\t\n"]],
      [admin, "insert into articles (company_id, title, body) values ($1, $2, 'A long enough body')", [company, NEW_LINES]],
      [admin, "insert into articles (company_id, title, body) values ($1, 'A title', $2)", [company, "\n".repeat(20)]],
    ];
    for (const [who, sql, params] of refused) await expect(queryAs(db, who, sql, params), sql).rejects.toThrow(/check constraint/);
  });

  it("stores text without empty space around it", async () => {
    await queryAs(db, customer, "select create_ticket($1, $2, $3)", [company, "\n  Printer is jammed \t", "\nPlease help\u00a0"]);
    const stored = (await db.query("select subject, (select body from messages m where m.ticket_id = t.id) as body from tickets t where subject like 'Printer%'")).rows;
    expect(stored).toEqual([{ subject: "Printer is jammed", body: "Please help" }]);
  });

  it("refuses text that is too long, also when padded with spaces", async () => {
    await queryAs(db, admin, "update companies set name = 'Ab' || repeat(' ', 100000) where id = $1", [company]);
    expect((await db.query("select length(name) as n from companies where id = $1", [company])).rows).toEqual([{ n: 2 }]);
    await expect(queryAs(db, admin, "update companies set name = repeat('a', 81) where id = $1", [company])).rejects.toThrow(/check constraint/);
    await expect(queryAs(db, admin, "insert into articles (company_id, title, body) values ($1, 'Title', repeat('a', 4001))", [company]))
      .rejects.toThrow(/check constraint/);
  });
});

it("refuses invitations to addresses that can't receive email", async () => {
  for (const email of ["not an@email.test", "a@b", "a@b.c,d@e.f", "x".repeat(250) + "@b.cd", "Upper@Example.test"]) {
    await expect(
      queryAs(db, admin, "insert into invitations (company_id, email, role, invited_by) values ($1, $2, 'agent', $3)", [company, email, admin]),
      email,
    ).rejects.toThrow();
  }
  await queryAs(db, admin, "insert into invitations (company_id, email, role, invited_by) values ($1, 'agent@example.test', 'agent', $2)", [company, admin]);
});

describe("files", () => {
  const upload = (name: string) => `${company}/${customer}/${name}`;
  const put = (path: string) =>
    queryAs(db, customer, `insert into storage.objects (bucket_id, name, metadata)
      values ('attachments', $1, '{"mimetype": "image/png", "size": 10}')`, [path]);

  it("accepts only <company>/<person>/<random id> as an upload path", async () => {
    await expect(put(upload("a/b/c"))).rejects.toThrow(/row-level security/);
    await expect(put(upload("not-a-uuid"))).rejects.toThrow(/row-level security/);
    await put(upload(crypto.randomUUID()));
  });

  it("needs a file name, and removes control characters", async () => {
    const send = async (name: unknown) => {
      const path = upload(crypto.randomUUID());
      await put(path);
      return queryAs(db, customer, "select add_message($1, 'A file', false, $2::jsonb)", [ticket, JSON.stringify([{ path, name }])]);
    };
    for (const name of ["", " \n", null]) await expect(send(name), String(name)).rejects.toThrow(/needs a name/);
    await send("ph\u0007oto.png");
    expect((await db.query("select file_name from attachments order by created_at desc limit 1")).rows).toEqual([{ file_name: "photo.png" }]);
    await expect(queryAs(db, customer, "select add_message($1, 'Files', false, $2::jsonb)", [ticket, "{}"])).rejects.toThrow(/up to 5 files/);
  });
});

it("always marks an alert as read now, whatever time is sent", async () => {
  const other = await addUser(db, "other@example.test");
  const empty = (await queryAs<{ id: string }>(db, other, "select create_company('No agents', 'no-agents', 'Owner') as id")).rows[0].id;
  const buyer = await addUser(db, "buyer@example.test");
  await queryAs(db, buyer, "select join_as_customer($1, 'Buyer')", [empty]);
  await queryAs(db, buyer, "select create_ticket($1, 'Nobody can answer', 'Text')", [empty]); // alerts the owner
  await queryAs(db, other, "update alerts set read_at = 'infinity'");
  const { rows } = await db.query<{ ok: boolean }>("select bool_and(read_at <= now() + interval '1 minute') as ok from alerts where user_id = $1", [other]);
  expect(rows).toEqual([{ ok: true }]);
});

it("keeps a blocked customer blocked when they join again", async () => {
  await queryAs(db, admin, "update memberships set is_active = false where user_id = $1", [customer]);
  await queryAs(db, customer, "select join_as_customer($1, 'Again')", [company]);
  expect((await db.query("select is_active from memberships where user_id = $1", [customer])).rows).toEqual([{ is_active: false }]);
});

describe("the limit on login emails", () => {
  // Only our server may ask. Otherwise anyone could use up someone else's limit.
  const ask = async (email: string, kind = "code", ip = "1.2.3.4") =>
    (await queryAsServer<{ ok: boolean }>(db, "select allow_auth_request($1, $2, $3) as ok", [email, ip, kind])).rows[0].ok;

  it("can't be used up by a visitor or a signed-in person calling the database directly", async () => {
    for (const user of [null, customer]) {
      await expect(queryAs(db, user, "select allow_auth_request('victim@example.test', '1.2.3.4', 'code')"))
        .rejects.toThrow(/permission denied/);
    }
  });

  it("allows 5 codes an hour for one email, then says no", async () => {
    const answers = [];
    for (let i = 0; i < 6; i++) answers.push(await ask(" Someone@Example.test "));
    expect(answers).toEqual([true, true, true, true, true, false]);
    expect(await ask("someone@example.test", "reset")).toBe(true); // another kind counts separately
  });

  it("allows 20 codes an hour from one internet address", async () => {
    const answers = [];
    for (let i = 0; i < 21; i++) answers.push(await ask(`person${i}@example.test`, "code", "5.6.7.8"));
    expect(answers.filter(Boolean)).toHaveLength(20);
    expect(answers.at(-1)).toBe(false);
  });

  it("refuses an unknown kind, and keeps its table closed", async () => {
    await expect(ask("a@b.test", "anything")).rejects.toThrow(/Unknown kind/);
    await expect(queryAs(db, null, "select * from auth_requests")).rejects.toThrow(/permission denied/);
    await expect(queryAs(db, customer, "delete from auth_requests")).rejects.toThrow(/permission denied/);
    expect((await db.query("select count(*)::int as n from auth_requests where email_hash like '%@%'")).rows).toEqual([{ n: 0 }]);
  });
});

describe("passwords chosen before confirming", () => {
  const passwordOf = async (email: string) =>
    (await db.query<{ encrypted_password: string | null }>("select encrypted_password from auth.users where email = $1", [email])).rows[0].encrypted_password;

  it("are cleared when the address is confirmed, so a stranger's password stops working", async () => {
    await db.query("insert into auth.users (id, email, email_confirmed_at, encrypted_password) values (gen_random_uuid(), 'owner@example.test', null, 'strangers-hash')");
    await db.query("update auth.users set email_confirmed_at = now() where email = 'owner@example.test'");
    expect(await passwordOf("owner@example.test")).toBeNull();
  });

  it("stay for accounts that were created confirmed, and for later changes", async () => {
    await db.query("insert into auth.users (id, email, email_confirmed_at, encrypted_password) values (gen_random_uuid(), 'demo@example.test', now(), 'demo-hash')");
    await db.query("update auth.users set encrypted_password = 'new-hash' where email = 'demo@example.test'");
    expect(await passwordOf("demo@example.test")).toBe("new-hash");
  });

  it("tells each person only whether they themselves have one", async () => {
    const has = async (user: string) => (await queryAs<{ h: boolean }>(db, user, "select has_password() as h")).rows[0].h;
    await db.query("update auth.users set encrypted_password = 'hash' where id = $1", [admin]);
    expect(await has(admin)).toBe(true);
    expect(await has(customer)).toBe(false);
    await expect(queryAs(db, null, "select has_password()")).rejects.toThrow(/permission denied/);
  });
});
