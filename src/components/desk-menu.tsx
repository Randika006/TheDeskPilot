"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

export type MenuItem = { href: string; name: string; icon: ReactNode; count?: number };

// The menu of the desk: always open on a computer, behind a button on a phone.
// It needs the browser only to know which page is open.
export function DeskMenu({ company, items, children }: { company: string; items: MenuItem[]; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // On the server the path can still start with /c/<company>. See src/proxy.ts.
  const path = usePathname().replace(/^\/c\/[^/]+/, "");
  const isCurrent = (href: string) => (href === "/desk" ? path === href || path.startsWith("/desk/tickets") : path.startsWith(href));
  const unread = items.reduce((sum, item) => sum + (item.count ?? 0), 0);

  return (
    <header className="border-b border-line bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between gap-4 px-4 py-3 lg:px-6 lg:py-5">
        <Link href={items[0].href} className="min-w-0 font-semibold break-words focus-visible:outline-2 focus-visible:outline-brand">{company}</Link>
        <button
          type="button" aria-expanded={isOpen} aria-controls="desk-menu" onClick={() => setIsOpen(!isOpen)}
          className="relative inline-flex items-center gap-2 rounded-lg border border-field px-3 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:hidden"
        >
          {isOpen ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />} Menu
          {unread > 0 && <Count value={unread} />}
        </button>
      </div>
      <div id="desk-menu" className={`${isOpen ? "flex" : "hidden"} flex-1 flex-col gap-6 px-3 pb-4 lg:flex`}>
        <nav aria-label="Main">
          <ul className="space-y-1">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href} onClick={() => setIsOpen(false)} aria-current={isCurrent(item.href) ? "page" : undefined}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand"
                >
                  {item.icon} {item.name}
                  {!!item.count && <span className="ml-auto"><Count value={item.count} /></span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto border-t border-line px-3 pt-4">{children}</div>
      </div>
    </header>
  );
}

function Count({ value }: { value: number }) {
  return (
    <span className="rounded-full bg-red-700 px-2 py-0.5 text-sm font-semibold text-white">
      {value}<span className="sr-only"> unread</span>
    </span>
  );
}
