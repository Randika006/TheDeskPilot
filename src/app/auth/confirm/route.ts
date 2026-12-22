import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getCompany } from "@/lib/access";
import { siteUrl } from "@/lib/company-address";
import { createClient } from "@/lib/supabase/server";

// People land here from the links in our emails: to confirm their address, or to
// choose a new password. Supabase has already checked the link; here we swap the
// one-time code for a session.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const company = await getCompany();
  const supabase = await createClient();
  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : { data: null, error: "The link has no code" };

  if (!error && data && "redirectType" in data && data.redirectType === "recovery") {
    // The page for a new password opens only with this note, for 15 minutes.
    (await cookies()).set("may_reset", "yes", { httpOnly: true, sameSite: "lax", maxAge: 15 * 60, secure: process.env.NODE_ENV === "production" });
    return Response.redirect(siteUrl("/reset-password", company?.slug));
  }

  // There is also an error when the link is opened in a different browser. A new
  // address is confirmed by then, so those people only need to log in.
  const next = error ? "/login?from=email" : company ? "/desk" : "/new-company";
  return Response.redirect(siteUrl(next, company?.slug));
}
