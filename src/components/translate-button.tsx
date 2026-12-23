"use client";

import { useState, useTransition } from "react";
import { linkStyle } from "./ui";

type Translation = { language: string; english: string } | { error: string };

// Shows an English translation of a customer's message, for staff only. The AI
// can be wrong, so the original stays above it.
export function TranslateButton({ translate }: { translate: () => Promise<Translation> }) {
  const [result, setResult] = useState<Translation>();
  const [isWorking, startWorking] = useTransition();

  function start() {
    if (isWorking) return; // pressed twice
    startWorking(async () => setResult(await translate()));
  }

  if (result && "english" in result) {
    return (
      <div role="status" className="rounded-lg border border-violet-200 bg-violet-50 px-4 py-3">
        <p className="text-sm text-muted">In English, from {result.language}. The AI can be wrong.</p>
        <p className="whitespace-pre-wrap break-words">{result.english}</p>
      </div>
    );
  }
  return (
    <p className="text-sm">
      <button type="button" aria-disabled={isWorking} onClick={start} className={linkStyle}>
        {isWorking ? "Translating…" : "Translate to English"}
      </button>
      {result && <span role="alert" className="ml-3 text-red-700">{result.error}</span>}
    </p>
  );
}
