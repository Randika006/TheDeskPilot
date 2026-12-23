"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/browser";

// Keeps the page up to date without a manual refresh. When a ticket or message
// changes, the page asks our server for fresh content. Supabase only tells
// people about rows they may read, and the server checks again anyway.
export function LiveUpdates({ companyId }: { companyId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout>;
    let isGone = false;
    // One reply changes two tables. Wait a moment, then refresh once.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 200);
    };
    const refreshWhenBack = () => {
      if (document.visibilityState === "visible") refresh();
    };

    const filter = `company_id=eq.${companyId}`;
    // Customers may not read the tickets table (it holds the urgency), so they
    // get no ticket events; a new message still refreshes their page.
    const channel = supabase
      .channel(`company:${companyId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets", filter }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "alerts", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_ai", filter }, refresh);

    // Attach the login before joining. Otherwise we would join as an anonymous
    // visitor, who may not read any rows, and no updates would arrive.
    supabase.realtime.setAuth().then(() => {
      if (isGone) return;
      channel.subscribe((status) => {
        // Also after reconnecting, in case something was missed.
        if (status === "SUBSCRIBED") refresh();
      });
    });
    document.addEventListener("visibilitychange", refreshWhenBack);

    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshWhenBack);
      supabase.removeChannel(channel);
    };
  }, [companyId, router]);

  return null;
}
