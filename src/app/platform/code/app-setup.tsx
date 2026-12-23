"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, primaryButton } from "@/components/ui";
import { checkAppCode, startSetup, type Setup } from "../actions";

export function AppCode({ factorId }: { factorId: string }) {
  return (
    <>
      <input type="hidden" name="factor_id" value={factorId} />
      <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus />
    </>
  );
}

// Shows a picture to scan, then asks for the first code to see that it worked.
export function AppSetup() {
  const [setup, setSetup] = useState<Setup>();
  const [isPending, start] = useTransition();
  const instructions = useRef<HTMLParagraphElement>(null);
  const isReady = setup !== undefined && !("error" in setup);

  useEffect(() => {
    if (isReady) instructions.current?.focus();
  }, [isReady]);

  if (!setup || "error" in setup) {
    return (
      <div className="space-y-4">
        <button type="button" aria-disabled={isPending} onClick={() => !isPending && start(async () => setSetup(await startSetup()))} className={primaryButton}>
          {isPending ? "Please wait…" : "Show me the picture to scan"}
        </button>
        {setup && <p role="alert" className="text-red-700">{setup.error}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {/* Gets the focus, because the button that was pressed is gone now. */}
      <p ref={instructions} tabIndex={-1} className="focus:outline-none">Scan this picture with the app. Keep it private: whoever scans it can make your codes.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- the picture is made by Supabase and is part of the page */}
      <img src={setup.picture} alt="The picture for your authenticator app" width={200} height={200} className="rounded-lg border border-line bg-white p-2" />
      <details>
        <summary className="cursor-pointer font-medium text-brand">I can&apos;t scan it</summary>
        <p className="mt-2">Type this key into the app: <code className="break-all">{setup.secret}</code></p>
      </details>
      <ActionForm action={checkAppCode} button="Finish"><AppCode factorId={setup.id} /></ActionForm>
    </div>
  );
}
