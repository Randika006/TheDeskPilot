import type { NextRequest } from "next/server";
import { getCompany } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";

// People land here from the link in the confirmation email. Supabase has
// already confirmed the address; here we swap the one-time code for a session.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const company = await getCompany();
  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : { error: "The link has no code" };

  // This also happens when the link is opened in a different browser. The
  // address is confirmed by then, so they only need to log in.
  const next = error ? "/login?from=email" : company ? "/desk" : "/new-company";
  return Response.redirect(siteUrl(next, company?.slug));
}
