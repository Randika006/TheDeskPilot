import { NextResponse, type NextRequest } from "next/server";
import { getRootDomain, readAddress } from "@/lib/company-address";

// Runs before every page. It reads the web address and picks the right space:
//   thedeskpilot.net/            -> src/app/page.tsx
//   dialog.thedeskpilot.net/     -> src/app/c/[company]/page.tsx, company = "dialog"
//
// This only chooses which page to show. It is NOT the security check: the
// database decides what data each person may read.
export function proxy(request: NextRequest) {
  const address = readAddress(request.headers.get("host") ?? "", getRootDomain());
  const url = request.nextUrl.clone();

  if (address.type === "unknown") {
    return new NextResponse("Address not found", { status: 404 });
  }

  if (address.type === "company") {
    url.pathname = `/c/${address.slug}${url.pathname}`;
    return NextResponse.rewrite(url);
  }

  // Company pages open only through the company's own address.
  if (url.pathname === "/c" || url.pathname.startsWith("/c/")) {
    return new NextResponse("Page not found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  // Skip API routes and static files.
  matcher: ["/((?!api/|_next/|favicon.ico).*)"],
};
