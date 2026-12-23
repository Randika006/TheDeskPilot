"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { secondaryButton } from "./ui";

type Draft = { id: string; text: string; note: string };

// Puts an AI draft into the message box. Nothing is sent until the agent
// presses Send. The two hidden fields let us see later if the agent changed it.
export function DraftButton({ write, messages }: {
  write: () => Promise<Draft | { error: string }>;
  messages: number; // how many messages the ticket has now
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<Draft & { messages: number }>();
  const [error, setError] = useState<string>();
  const [isWriting, startWriting] = useTransition();

  // The form is emptied after sending. Then the draft is finished too.
  useEffect(() => {
    const form = button.current!.form!;
    const clear = () => { setDraft(undefined); setError(undefined); };
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);

  function start() {
    if (isWriting) return; // pressed twice
    const box = button.current!.form!.elements.namedItem("body") as HTMLTextAreaElement;
    if (box.value.trim()) return setError("Empty the message box first. A draft would replace what you wrote.");

    setDraft(undefined);
    setError(undefined);
    startWriting(async () => {
      const result = await write();
      if ("error" in result) return setError(result.error);
      if (box.value.trim()) return setError("You started writing, so the draft was not used.");
      box.value = result.text;
      box.focus();
      setDraft({ ...result, messages });
    });
  }

  return (
    <div className="space-y-2">
      <button ref={button} type="button" aria-disabled={isWriting} onClick={start} className={secondaryButton}>
        {isWriting ? "Writing…" : "Write a draft with AI"}
      </button>
      {draft && (
        <>
          <p role="status" className="text-slate-700"><strong>Check before sending.</strong> {draft.note}</p>
          <input type="hidden" name="draft_id" value={draft.id} />
          <input type="hidden" name="draft_text" value={draft.text} />
          {draft.messages !== messages && (
            <p role="alert" className="font-semibold text-red-700">
              There is a new message since this draft was written. Read it before you send.
            </p>
          )}
        </>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  );
}
