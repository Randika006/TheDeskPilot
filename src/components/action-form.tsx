"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { primaryButton } from "./ui";

export type FormState = { error?: string; message?: string };
export type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

// A form that runs a server action and shows its error or success message.
export function ActionForm({ action, button, buttonLabel, buttonStyle = primaryButton, className = "space-y-5", children }: {
  action: FormAction;
  button: string;
  buttonLabel?: string; // for screen readers, when many buttons have the same name
  buttonStyle?: string;
  className?: string;
  children?: ReactNode;
}) {
  const [state, run, isPending] = useActionState(action, {});

  return (
    <form
      // Used only if someone submits before the page is ready. Without it, the
      // browser would put the fields, even a password, in the web address.
      method="post"
      className={className}
      // Handled here, not with action={run}, so that a mistake doesn't empty the form.
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return; // pressed twice
        const form = event.currentTarget;
        startTransition(() => run(new FormData(form)));
      }}
    >
      {children}
      <button aria-disabled={isPending} aria-label={isPending ? undefined : buttonLabel} className={buttonStyle}>{isPending ? "Please wait…" : button}</button>
      {state.error && <p role="alert" className="text-red-700">{state.error}</p>}
      {state.message && <p role="status" className="text-brand">{state.message}</p>}
    </form>
  );
}
