"use client";

import Link from "next/link";
import { useState } from "react";
import { checkCode, sendCode } from "@/app/auth/actions";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Field, linkStyle } from "@/components/ui";

// Two steps on one page: first the name and email, then the code.
export function ChatLogin() {
  const [sentTo, setSentTo] = useState<{ name: string; email: string }>();

  const send: FormAction = async (state, form) => {
    const result = await sendCode(state, form);
    if (!result.error) setSentTo({ name: String(form.get("full_name")), email: String(form.get("email")) });
    return result;
  };

  if (!sentTo) {
    return (
      <>
        <ActionForm key="email" action={send} button="Send me a code">
          <Field label="Your name" name="full_name" autoComplete="name" maxLength={80} />
          <Field label="Email" name="email" type="email" autoComplete="email" />
        </ActionForm>
        <p className="text-muted">Do you have a password? <Link href="/login" className={linkStyle}>Log in with it</Link></p>
      </>
    );
  }
  return (
    <>
      <p role="status">We sent a code to <strong className="break-all">{sentTo.email}</strong>. It can take a minute. Please also look in the spam folder.</p>
      <ActionForm key="code" action={checkCode} button="Open the chat">
        <input type="hidden" name="full_name" value={sentTo.name} />
        <input type="hidden" name="email" value={sentTo.email} />
        <Field label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" maxLength={12} autoFocus />
      </ActionForm>
      <button type="button" onClick={() => setSentTo(undefined)} className={linkStyle}>Use another email, or send a new code</button>
    </>
  );
}
