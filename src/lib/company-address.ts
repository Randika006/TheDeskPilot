// Works out which company a web address belongs to.
// Example: "dialog.thedeskpilot.net" belongs to the company "dialog".

// Addresses that companies may not register, because we need them ourselves.
export const RESERVED_NAMES = [
  "www", "app", "api", "admin", "mail", "smtp", "send", "ftp",
  "ns1", "ns2", "status", "help", "support", "docs", "blog",
  "login", "signup", "static", "assets", "cdn",
];

export type Address =
  | { type: "main" } // our own website
  | { type: "company"; slug: string } // one company's space
  | { type: "unknown" }; // not an address we serve

// 3 to 40 characters: small letters, numbers and dashes, no dash at either end.
export function isValidCompanySlug(slug: string): boolean {
  return (
    /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug) &&
    !RESERVED_NAMES.includes(slug)
  );
}

// Turns a company name into an address: "Dialog (Pvt) Ltd" -> "dialog-pvt-ltd".
export function suggestSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-/, "").slice(0, 40).replace(/-$/, "");
}

// The main domain, for example "thedeskpilot.net". It is "localhost:3000" on a laptop.
export function getRootDomain(): string {
  return process.env.ROOT_DOMAIN || "localhost:3000";
}

// The address the visitor typed. After a form redirects, Next.js loads the next
// page through its own internal address and keeps the real one in this header.
export function getVisitorHost(headers: Headers): string {
  return headers.get("x-forwarded-host") ?? headers.get("host") ?? "";
}

// The visitor's internet address, for the login limits. Vercel sets these
// headers itself, so a visitor can't fake them.
export function getVisitorIp(headers: Headers): string {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}

export function readAddress(host: string, rootDomain: string): Address {
  const name = removePort(host);
  const root = removePort(rootDomain);

  if (name === root || name === `www.${root}`) return { type: "main" };

  // Vercel gives every deployment its own test address.
  if (name.endsWith(".vercel.app")) return { type: "main" };

  if (name.endsWith(`.${root}`)) {
    const slug = name.slice(0, -(root.length + 1));
    if (isValidCompanySlug(slug)) return { type: "company", slug };
  }

  return { type: "unknown" };
}

function removePort(host: string): string {
  return host.toLowerCase().replace(/:\d+$/, "");
}

// Full web address of the main site, or of one company.
export function siteUrl(path: string, slug?: string): string {
  const root = getRootDomain();
  const protocol = root.startsWith("localhost") ? "http" : "https";
  return `${protocol}://${slug ? `${slug}.` : ""}${root}${path}`;
}
