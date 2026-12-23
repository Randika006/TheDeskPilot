"use client";

import { useEffect, useRef } from "react";

const LONG_CHAT = 3; // messages: shorter chats fit on the screen anyway

// Put this after the last message of a chat. When the page opens, and when a new
// message arrives, the page moves down to the newest one, like other chat apps.
export function KeepAtEnd({ messages }: { messages: number }) {
  const end = useRef<HTMLDivElement>(null);
  const before = useRef<number>(undefined);

  useEffect(() => {
    const isFirst = before.current === undefined;
    if (isFirst ? messages > LONG_CHAT : messages > (before.current ?? 0)) {
      end.current?.scrollIntoView({ block: "center" });
    }
    before.current = messages;
  }, [messages]);

  return <div ref={end} />;
}
