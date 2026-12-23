"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { shortenFileName } from "@/lib/form";
import { createClient } from "@/lib/supabase/browser";
import type { FormAction } from "./action-form";
import { inputStyle, primaryButton } from "./ui";

const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
// The storage bucket has the same limits, so skipping this check gains nothing.
const TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

// A message with files. The browser sends the files straight to storage, then
// sends the message with a list of where they are.
export function MessageForm({ action, folder, label, button, children }: {
  action: FormAction;
  folder: string; // "<company id>/<person's id>"
  label: string;
  button: string;
  children?: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string>();
  const [isSending, startSending] = useTransition();

  function send() {
    if (isSending) return; // pressed twice
    const data = new FormData(form.current!);
    // Checked before any file is uploaded, so no unused files are left behind.
    if (!String(data.get("body") ?? "").trim()) return setError("Write a message first.");
    const files = data.getAll("files").filter((file): file is File => file instanceof File && file.name !== ""); // no file chosen gives an empty one
    data.delete("files");

    const problem = findProblem(files);
    setError(problem);
    if (problem) return;

    startSending(async () => {
      const uploaded = await upload(files, folder);
      if (!uploaded) return setError("A file could not be uploaded. Please try again.");

      data.set("uploaded", JSON.stringify(uploaded));
      const result = await action({}, data);
      if (result?.error) setError(result.error);
      else form.current?.reset();
    });
  }

  return (
    <form
      ref={form}
      method="post" // see action-form.tsx
      className="group space-y-5" // "group" lets the note option change the colours
      onInput={() => setError(undefined)}
      onSubmit={(event) => { event.preventDefault(); send(); }}
    >
      {children}
      <div className="space-y-1.5">
        <label htmlFor="body" className="block font-medium">{label}</label>
        <textarea id="body" name="body" required maxLength={5000} rows={5} className={`max-h-96 min-h-36 w-full field-sizing-content ${inputStyle} group-has-[[value=on]:checked]:bg-amber-50`} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="files" className="block font-medium">Photos or files (optional)</label>
        <input
          id="files" name="files" type="file" multiple accept={TYPES.join(",")} aria-describedby="files-hint"
          className="block w-full text-slate-700 file:mr-4 file:rounded-lg file:border file:border-solid file:border-field file:bg-white file:px-4 file:py-2 file:font-medium hover:file:bg-slate-100"
        />
        <p id="files-hint" className="text-sm text-muted">Up to 5 files, 5 MB each. Photos, PDF, Word, Excel or text.</p>
      </div>
      <button aria-disabled={isSending} className={primaryButton}>{isSending ? "Sending…" : button}</button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
  );
}

function findProblem(files: File[]): string | undefined {
  if (files.length > MAX_FILES) return "Choose up to 5 files.";
  const empty = files.find((file) => file.size === 0);
  if (empty) return `${empty.name} is empty.`;
  const tooBig = files.find((file) => file.size > MAX_BYTES);
  if (tooBig) return `${tooBig.name} is larger than 5 MB.`;
  const wrongType = files.find((file) => !TYPES.includes(file.type));
  if (wrongType) return `${wrongType.name} is a type of file we can't accept.`;
}

async function upload(files: File[], folder: string) {
  const storage = createClient().storage.from("attachments");
  const uploaded = files.map((file) => ({ file, path: `${folder}/${crypto.randomUUID()}` }));
  const results = await Promise.all(
    uploaded.map(({ file, path }) => storage.upload(path, file, { contentType: file.type })),
  );
  if (results.some((result) => result.error)) return null;
  return uploaded.map(({ file, path }) => ({ path, name: shortenFileName(file.name) }));
}
