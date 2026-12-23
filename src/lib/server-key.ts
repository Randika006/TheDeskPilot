import { createClient } from "@supabase/supabase-js";

// The only place that reads SUPABASE_SECRET_KEY. Our server uses it to call
// two kinds of database function that no visitor may call: the ai_... functions
// and allow_auth_request (the login limit). See AGENTS.md.
// No Next.js imports here, so scripts can use it too.

function connect() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}

export async function callAsServer<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await connect().rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as T;
}
