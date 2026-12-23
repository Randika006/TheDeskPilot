import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getRootDomain, getVisitorHost, readAddress } from "@/lib/company-address";
import { cookieOptions } from "@/lib/supabase/login-cookie";

// Runs before every page and does two jobs.
//
// 1. Reads the web address and picks the right space:
//      thedeskpilot.net/login         -> src/app/login
//      dialog.thedeskpilot.net/login  -> src/app/c/[company]/login
// 2. Keeps people signed in by renewing their session cookie.
//
// This is NOT the security check: the database decides what data each person
// may read.
export async function proxy(request: NextRequest) {
  const address = readAddress(getVisitorHost(request.headers), getRootDomain());
  const url = request.nextUrl.clone();

  if (address.type === "unknown") {
    return new NextResponse("Address not found", { status: 404 });
  }
  // Company pages open only through the company's own address.
  if (address.type === "main" && (url.pathname === "/c" || url.pathname.startsWith("/c/"))) {
    return new NextResponse("Page not found", { status: 404 });
  }

  // Links in emails (/auth/...) are handled by the same code for every address.
  const showCompanyPage = address.type === "company" && !url.pathname.startsWith("/auth/");
  if (showCompanyPage) url.pathname = `/c/${address.slug}${url.pathname}`;

  const buildResponse = () =>
    showCompanyPage ? NextResponse.rewrite(url, { request }) : NextResponse.next({ request });

  let response = buildResponse();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          // Give the renewed session to the page, and also to the browser.
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = buildResponse();
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );
  await supabase.auth.getClaims(); // renews the session if it is about to end

  return response;
}

export const config = {
  // Skip API routes, static files and the icons, which are the same everywhere.
  matcher: ["/((?!api/|_next/|favicon.ico|icon.svg|apple-icon.png).*)"],
};
