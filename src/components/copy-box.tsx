"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { inputStyle, secondaryButton } from "./ui";

// Text that people take somewhere else, with a button that copies it.
export function CopyBox({ label, text }: { label: string; text: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [result, setResult] = useState<"copied" | "failed">();
  const isCopied = result === "copied";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
      setTimeout(() => setResult(undefined), 2000);
    } catch {
      // Some browsers don't allow it. Select the text, so that people can copy it themselves.
      box.current?.select();
      setResult("failed");
    }
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      <textarea
        ref={box} readOnly aria-label={label} value={text} rows={1} onFocus={(event) => event.target.select()}
        className={`min-w-0 flex-1 basis-64 resize-none field-sizing-content font-mono text-sm break-all ${inputStyle}`}
      />
      <button type="button" onClick={copy} className={secondaryButton}>
        {isCopied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
        <span role="status">{isCopied ? "Copied" : "Copy"}</span>
      </button>
      {result === "failed" && <p role="alert" className="basis-full text-red-700">Your browser didn&apos;t allow it. The text is selected, so press Ctrl+C or Cmd+C.</p>}
    </div>
  );
}
