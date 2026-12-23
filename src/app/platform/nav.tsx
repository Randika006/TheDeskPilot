"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/platform", name: "Companies" },
  { href: "/platform/history", name: "History" },
  { href: "/companies?all=1", name: "My companies" },
];
const link = "rounded font-medium text-slate-700 underline-offset-8 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand aria-[current=page]:text-brand aria-[current=page]:underline";

// The superadmin's menu. It needs the browser only to know which page is open.
export function PlatformNav() {
  const path = usePathname();
  const isCurrent = (href: string) =>
    href === "/platform" ? path === href || path.startsWith("/platform/companies") : path === href;

  return (
    <nav aria-label="Main" className="order-last flex basis-full flex-wrap gap-x-6 gap-y-2 sm:order-none sm:flex-1 sm:basis-0">
      {LINKS.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isCurrent(item.href) ? "page" : undefined} className={link}>{item.name}</Link>
      ))}
    </nav>
  );
}
