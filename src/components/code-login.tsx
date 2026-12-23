"use client";

import Link from "next/link";
import { useState } from "react";
import { checkCode, sendCode } from "@/app/auth/actions";
import { ActionForm, type FormAction } from "./action-form";
import { Field, linkStyle } from "./ui";

// Logging in or signing up without a password, used by the chat and by sign-up.
// Two steps on one page: first the name and email, then the code. Someone new
// gets an account. next is the page to open afterwards, for example a ticket
// from a link in an email. button is the last step, such as "Open the chat".
export function CodeLogin({ next, button, hint }: { next?: string; button: string; hint: string }) {
  const [person, setPerson] = useState({ name: "", email: "" });
  const [isCodeSent, setIsCodeSent] = useState(false);

  const send: FormAction = async (state, form) => {
    const result = await sendCode(state, form);
    // Kept, so that nothing has to be typed again after "Use another email".
    setPerson({ name: String(form.get("full_name") ?? ""), email: String(form.get("email") ?? "") });
    if (!result.error) setIsCodeSent(true);
    return result;
  };

  return (
    <>
      {/* Always on the page, so that screen readers announce the new text. */}
      <p role="status" className={isCodeSent ? "" : "sr-only"}>
        {isCodeSent && (
          <>We sent a code to <strong className="break-all">{person.email}</strong>. It can take a minute. Please also look in the spam folder.</>
        )}
      </p>
      {isCodeSent ? (
        <>
          <ActionForm key="code" action={checkCode} button={button}>
            <input type="hidden" name="full_name" value={person.name} />
            <input type="hidden" name="email" value={person.email} />
            {next && <input type="hidden" name="next" value={next} />}
            <Field label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" maxLength={12} autoFocus />
          </ActionForm>
          <button type="button" onClick={() => setIsCodeSent(false)} className={linkStyle}>Use another email, or send a new code</button>
        </>
      ) : (
        <>
          <ActionForm key="email" action={send} button="Send me a code">
            <Field label="Your name" name="full_name" autoComplete="name" maxLength={80} defaultValue={person.name} />
            <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={person.email} />
          </ActionForm>
          <p className="text-muted">{hint}</p>
          <p className="text-muted">
            Do you have a password? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className={linkStyle}>Log in with it</Link>
          </p>
        </>
      )}
    </>
  );
}
