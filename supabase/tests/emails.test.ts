import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { addUser, createTestDatabase, queryAs } from "./test-database";

// Two companies. "alpha" has a ticket, and people of "beta" try to use it.
let db: PGlite;
let alpha: string, beta: string, ticket: string;
let admin: string, agent: string, customer: string, stranger: string, outsider: string;

const addCompany = async (slug: string) =>
  (await db.query<{ id: string }>("insert into companies (name, slug) values ($1, $1) returning id", [slug])).rows[0].id;

async function addMember(company: string, role: string, email = `${crypto.randomUUID()}@example.test`) {
  const id = await addUser(db, email);
  await db.query("insert into memberships (company_id, user_id, role, full_name) values ($1, $2, $3, 'Name')", [company, id, role]);
  return id;
}

async function report(user = customer) {
  const { rows } = await queryAs<{ number: number }>(db, user, "select public.create_ticket($1, 'No internet', 'Please help') as number", [alpha]);
  return (await db.query<{ id: string }>("select id from tickets where company_id = $1 and number = $2", [alpha, rows[0].number])).rows[0].id;
}

const reply = (user: string, internal = false) => queryAs(db, user, "select public.add_message($1, 'Hello', $2)", [ticket, internal]);
const startReply = async (user: string | null, id = ticket) => (await queryAs(db, user, "select * from public.start_reply_email($1)", [id])).rows;

const invite = async (email: string, company = alpha, by = admin) =>
  (await queryAs<{ id: string }>(db, by,
    "insert into invitations (company_id, email, role, invited_by) values ($1, $2, 'agent', $3) returning id", [company, email, by])).rows[0].id;
const startInvitation = async (user: string | null, id: string) =>
  (await queryAs<{ ok: boolean }>(db, user, "select public.start_invitation_email($1) as ok", [id])).rows[0].ok;

beforeEach(async () => {
  db = await createTestDatabase();
  [alpha, beta] = [await addCompany("alpha"), await addCompany("beta")];
  admin = await addMember(alpha, "admin");
  agent = await addMember(alpha, "agent");
  customer = await addMember(alpha, "customer", "nimal@example.test");
  stranger = await addMember(alpha, "customer");
  outsider = await addMember(beta, "admin");
  ticket = await report();
});

describe("an email about a reply", () => {
  it("goes to the ticket's customer", async () => {
    await reply(agent);
    expect(await startReply(agent)).toEqual([{ email: "nimal@example.test", number: 1, subject: "No internet" }]);
  });

  it("never gives a customer's address to other people", async () => {
    await reply(agent);
    for (const user of [outsider, stranger, customer]) {
      await expect(startReply(user)).rejects.toThrow(/Ticket not found/);
    }
    await expect(startReply(null)).rejects.toThrow(/permission denied/);
  });

  it("is not sent for a note, or before anybody has answered", async () => {
    expect(await startReply(agent)).toEqual([]);
    await reply(agent, true);
    expect(await startReply(agent)).toEqual([]);
  });

  it("is sent once for several replies in a row, and again after the customer answers", async () => {
    await reply(agent);
    expect(await startReply(agent)).toHaveLength(1);
    await reply(agent);
    expect(await startReply(agent)).toEqual([]);
    await reply(customer);
    await reply(agent);
    expect(await startReply(agent)).toHaveLength(1);
  });

  it("is not sent to demo accounts, or to a customer whose access is switched off", async () => {
    await reply(agent);
    await db.query("update auth.users set email = 'customer1@demo.thedeskpilot.net' where id = $1", [customer]);
    expect(await startReply(agent)).toEqual([]);
    await db.query("update auth.users set email = 'nimal@example.test' where id = $1", [customer]);
    await db.query("update memberships set is_active = false where user_id = $1", [customer]);
    expect(await startReply(agent)).toEqual([]);
  });
});

describe("an invitation email", () => {
  it("may be started only by an admin of that company", async () => {
    const id = await invite("kamala@example.test");
    for (const user of [agent, customer, outsider]) {
      await expect(startInvitation(user, id)).rejects.toThrow(/Invitation not found/);
    }
    await expect(startInvitation(null, id)).rejects.toThrow(/permission denied/);
    expect(await startInvitation(admin, id)).toBe(true);
  });

  it("is not sent for an expired invitation", async () => {
    const id = await invite("kamala@example.test");
    await db.query("update invitations set expires_at = now() - interval '1 minute' where id = $1", [id]);
    await expect(startInvitation(admin, id)).rejects.toThrow(/Invitation not found/);
  });
});

describe("the limits", () => {
  it("allow 5 invitations a day for each company", async () => {
    for (let i = 0; i < 5; i++) expect(await startInvitation(admin, await invite(`a${i}@example.test`))).toBe(true);
    expect(await startInvitation(admin, await invite("a6@example.test"))).toBe(false);
    expect(await startInvitation(outsider, await invite("b1@example.test", beta, outsider))).toBe(true);
  });

  it("stop at 40 emails a day for everybody together", async () => {
    await db.query("insert into email_log (company_id, kind) select $1, 'reply' from generate_series(1, 40)", [beta]);
    await reply(agent);
    expect(await startReply(agent)).toEqual([]);
    await db.query("update email_log set created_at = now() - interval '25 hours'");
    expect(await startReply(agent)).toHaveLength(1);
  });

  it("nobody can read or change the list of emails", async () => {
    for (const user of [admin, customer, null]) {
      await expect(queryAs(db, user, "select * from email_log")).rejects.toThrow(/permission denied/);
      await expect(queryAs(db, user, "delete from email_log")).rejects.toThrow(/permission denied/);
    }
  });
});

describe("changing your name", () => {
  it("changes only your own name, in this company", async () => {
    await queryAs(db, agent, "select public.set_my_name($1, '  Kamala  ')", [alpha]);
    const { rows } = await db.query("select user_id, role from memberships where full_name = 'Kamala'");
    expect(rows).toEqual([{ user_id: agent, role: "agent" }]);
  });

  it("is refused in another company, and for an empty name", async () => {
    await expect(queryAs(db, agent, "select public.set_my_name($1, 'X')", [beta])).rejects.toThrow(/not a member/);
    await expect(queryAs(db, agent, "select public.set_my_name($1, ' ')", [alpha])).rejects.toThrow(/check constraint/);
    await expect(queryAs(db, null, "select public.set_my_name($1, 'X')", [alpha])).rejects.toThrow(/permission denied/);
  });
});
