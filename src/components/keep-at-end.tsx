"use client";

import { useEffect, useRef } from "react";

// Put this after the last message of a chat. When a new message arrives, the
// page moves down to it, like in other chat apps.
export function KeepAtEnd({ messages }: { messages: number }) {
  const end = useRef<HTMLDivElement>(null);
  const before = useRef(messages);

  useEffect(() => {
    if (messages > before.current) end.current?.scrollIntoView({ block: "center" });
    before.current = messages;
  }, [messages]);

  return <div ref={end} />;
}
