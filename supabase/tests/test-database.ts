import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

// A real Postgres database that lives in memory. It runs our real migration
// files, so the tests check the same security rules that go live.

// The parts that Supabase normally provides.
const SUPABASE_STAND_IN = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.user_id', true), '')::uuid
  $$;
  -- Supabase can hand out wide permissions by default. Copy that here, so the
  -- tests prove that our migrations take them away again.
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  const folder = path.resolve(__dirname, "../migrations");
  for (const file of readdirSync(folder).sort()) {
    await db.exec(readFileSync(path.join(folder, file), "utf8"));
  }
  return db;
}

export async function addUser(db: PGlite, email: string, confirmed = true): Promise<string> {
  const id = crypto.randomUUID();
  await db.query("insert into auth.users values ($1, $2, $3)", [id, email, confirmed ? new Date() : null]);
  return id;
}

// Runs a query exactly as a signed-in person would, or as a visitor if userId is null.
export async function queryAs<T = Record<string, unknown>>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
) {
  return db.transaction(async (tx: Transaction) => {
    await tx.query("select set_config('request.user_id', $1, true)", [userId ?? ""]);
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return tx.query<T>(sql, params);
  });
}
