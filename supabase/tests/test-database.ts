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
  create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz, encrypted_password text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.user_id', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select jsonb_build_object('aal', nullif(current_setting('request.aal', true), ''))
  $$;
  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb,
    created_at timestamptz default now(), unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1 : cardinality(string_to_array(name, '/')) - 1]
  $$;
  create publication supabase_realtime;
  -- The scheduler's tables, so that functions which read them can be tested.
  create schema cron;
  create table cron.job (jobid bigint primary key, jobname text);
  create table cron.job_run_details (jobid bigint, status text, end_time timestamptz);
  -- Supabase can hand out wide permissions by default. Copy that here, so the
  -- tests prove that our migrations take them away again.
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  -- The live project gives the server key (service_role) nothing by itself, so
  -- a migration that forgets to grant it a function fails here too.
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  const folder = path.resolve(__dirname, "../migrations");
  // The in-memory database has no scheduler, so skip the files that start a job.
  for (const file of readdirSync(folder).sort()) {
    const sql = readFileSync(path.join(folder, file), "utf8");
    if (!sql.includes("cron.schedule(")) await db.exec(sql);
  }
  return db;
}

export async function addUser(db: PGlite, email: string, confirmed = true): Promise<string> {
  const id = crypto.randomUUID();
  await db.query("insert into auth.users values ($1, $2, $3)", [id, email, confirmed ? new Date() : null]);
  return id;
}

// Runs a query exactly as a signed-in person would, or as a visitor if userId is
// null. "aal2" means that they also used a code from an authenticator app.
export async function queryAs<T = Record<string, unknown>>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
  aal: "aal1" | "aal2" = "aal1",
) {
  return db.transaction(async (tx: Transaction) => {
    await tx.query("select set_config('request.user_id', $1, true), set_config('request.aal', $2, true)", [userId ?? "", aal]);
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return tx.query<T>(sql, params);
  });
}

// Runs a query as our own server does with the secret key. The live project
// gives this role no permissions by itself, so take away the ones that the
// stand-in handed out.
export async function queryAsServer<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx: Transaction) => {
    await tx.exec("revoke all on all tables in schema public from service_role");
    await tx.exec("set local role service_role");
    return tx.query<T>(sql, params);
  });
}
