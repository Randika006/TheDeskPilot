"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inputStyle, secondaryButton } from "./ui";

// Text that people take somewhere else, with a button that copies it. button
// says what is copied, such as "Copy link", so that each button has its own name.
export function CopyBox({ label, text, button, rows = 1 }: { label: string; text: string; button: string; rows?: number }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [result, setResult] = useState<"copied" | "failed">();

  useEffect(() => () => clearTimeout(timer.current), []); // stop the timer when the page closes

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
      timer.current = setTimeout(() => setResult(undefined), 2000);
    } catch {
      // Some browsers don't allow it. Select the text, so that people can copy it themselves.
      box.current?.select();
      setResult("failed");
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-3">
        <textarea
          ref={box} readOnly aria-label={label} value={text} rows={rows}
          onFocus={(event) => event.target.select()}
          className={`min-w-0 flex-1 basis-64 resize-none field-sizing-content font-mono text-sm break-all ${inputStyle}`}
        />
        <button type="button" onClick={copy} className={secondaryButton}>
          {result === "copied" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />} {button}
        </button>
      </div>
      {/* Outside the button, so that screen readers announce it. */}
      <p role="status" className={result === "failed" ? "text-red-700" : "text-sm text-brand"}>
        {result === "copied" && "Copied."}
        {result === "failed" && "Your browser didn't allow it. The text is selected, so press Ctrl+C or Cmd+C."}
      </p>
    </div>
  );
}
