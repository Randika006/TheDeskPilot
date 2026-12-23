import { createBrowserClient } from "@supabase/ssr";
import { cookieOptions } from "./login-cookie";

// The same login and the same database rules, but running in the browser.
// Used only for uploading files and for live updates.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions },
  );
}
