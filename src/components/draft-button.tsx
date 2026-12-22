"use client";

import { useState, useTransition } from "react";
import { secondaryButton } from "./ui";

type Draft = { id: string; text: string; note: string } | { error: string };

// Puts an AI draft into the message box. Nothing is sent until the agent
// presses Send. The two hidden fields let us see later if the agent changed it.
export function DraftButton({ write }: { write: () => Promise<Draft> }) {
  const [draft, setDraft] = useState<Draft>();
  const [isWriting, startWriting] = useTransition();

  function start(button: HTMLButtonElement) {
    const box = button.form!.elements.namedItem("body") as HTMLTextAreaElement;
    if (box.value.trim()) return setDraft({ error: "Empty the message box first. A draft would replace what you wrote." });

    startWriting(async () => {
      const result = await write();
      if ("text" in result) {
        box.value = result.text;
        box.focus();
      }
      setDraft(result);
    });
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={isWriting} onClick={(event) => start(event.currentTarget)} className={secondaryButton}>
        {isWriting ? "Writing…" : "Write a draft with AI"}
      </button>
      {draft && "text" in draft && (
        <>
          <p role="status" className="text-slate-700"><strong>Check before sending.</strong> {draft.note}</p>
          <input type="hidden" name="draft_id" value={draft.id} />
          <input type="hidden" name="draft_text" value={draft.text} />
        </>
      )}
      {draft && "error" in draft && <p role="alert" className="text-red-700">{draft.error}</p>}
    </div>
  );
}
