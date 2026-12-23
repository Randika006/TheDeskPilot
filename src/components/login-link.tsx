"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { LOGIN_COOKIE } from "@/lib/supabase/login-cookie";

const never = () => () => {}; // the cookie doesn't change while the page is open

// "Log in", or "Open my desk" for someone who already did. The browser looks
// for the login by itself, so the front page doesn't have to wait for it.
export function LogInLink({ className }: { className: string }) {
  const isLoggedIn = useSyncExternalStore(
    never,
    () => document.cookie.split("; ").some((cookie) => new RegExp(`^${LOGIN_COOKIE}(\\.\\d+)?=`).test(cookie)),
    () => false, // on the server we don't know yet
  );
  return <Link href={isLoggedIn ? "/companies" : "/login"} className={className}>{isLoggedIn ? "Open my desk" : "Log in"}</Link>;
}
