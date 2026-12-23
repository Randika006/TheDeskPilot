import Link from "next/link";
import type { ReactNode } from "react";
import { logOut } from "@/app/auth/actions";
import { Logo } from "@/components/logo";
import { secondaryButton } from "@/components/ui";
import { PlatformNav } from "./nav";


// The frame around the superadmin's pages.
export function PlatformFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-3 px-4 sm:gap-x-8 py-3 sm:px-6">
          <Link href="/platform" className="flex items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
            <Logo /> <span className="rounded-md bg-ink px-2 py-0.5 text-sm font-medium text-white">Superadmin</span>
          </Link>
          <PlatformNav />
          <form action={logOut} method="post"><button className={secondaryButton}>Log out</button></form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">{children}</main>
    </>
  );
}
