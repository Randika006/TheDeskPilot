import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logIn, requestReset, resetPassword } from "@/app/auth/actions";
import { siteUrl } from "@/lib/company-address";
import { MIN_PASSWORD } from "@/lib/form";
import { ActionForm } from "./action-form";
import { CodeLogin } from "./code-login";
import { FlightPaths } from "./flight-paths";
import { Field, FormPage, linkStyle, secondaryButton } from "./ui";

// Signing up needs no password: an emailed code proves the address first. A
// password chosen before that could belong to a stranger, so people choose one
// afterwards on My account (see supabase/migrations/..._no_password_before_confirming.sql).
export function SignUpPage({ brand, title, intro, next }: { brand?: string; title: string; intro: string; next?: string }) {
  return (
    <FormPage brand={brand} title={title} intro={intro}>
      <FlightPaths />
      <CodeLogin next={next} button="Continue" hint="Already have an account? Use the same email, and the code logs you in." />
      <p className="text-sm text-muted">
        By continuing you accept the <a href={siteUrl("/terms")} className={linkStyle}>terms</a>. See also our <a href={siteUrl("/privacy")} className={linkStyle}>privacy page</a>.
      </p>
    </FormPage>
  );
}

// Shown after a link in an email didn't work, for example in another browser.
export const EMAIL_NOTICE = "Please log in to continue. If you wanted a new password, ask for the link again and open it in this same browser.";

// next is the page to open afterwards, for example a ticket from a link in an email.
export function LogInPage({ brand, notice, next }: { brand?: string; notice?: string; next?: string }) {
  return (
    <FormPage brand={brand} title="Log in" intro={notice}>
      <FlightPaths />
      {/* Many people have no password: they log in with a code. On a company's
          site, the code page is the chat. */}
      {brand ? (
        <Link href={next ? `/chat?next=${encodeURIComponent(next)}` : "/chat"} className={`w-full ${secondaryButton}`}>
          Customer? Get a code by email
        </Link>
      ) : (
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className={`w-full ${secondaryButton}`}>No password? Get a code by email</Link>
      )}
      <ActionForm action={logIn} button="Log in">
        {next && <input type="hidden" name="next" value={next} />}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
      <p><Link href="/forgot-password" className={linkStyle}>Forgot your password?</Link></p>
      <p>New here? <Link href="/signup" className={linkStyle}>Create an account</Link></p>
    </FormPage>
  );
}

export function ForgotPasswordPage({ brand }: { brand?: string }) {
  return (
    <FormPage brand={brand} title="Forgot your password?" intro="Enter your email, and we send you a link to choose a new one.">
      <FlightPaths />
      <ActionForm action={requestReset} button="Send the link">
        <Field label="Email" name="email" type="email" autoComplete="email" />
      </ActionForm>
      <p><Link href="/login" className={linkStyle}>Back to log in</Link></p>
    </FormPage>
  );
}

export async function ResetPasswordPage({ brand }: { brand?: string }) {
  if (!(await cookies()).has("may_reset")) redirect("/forgot-password");
  return (
    <FormPage brand={brand} title="Choose a new password" intro="Your other devices will be logged out.">
      <FlightPaths />
      <ActionForm action={resetPassword} button="Save the new password">
        <NewPassword label="New password" />
      </ActionForm>
    </FormPage>
  );
}

export function NewPassword({ label }: { label: string }) {
  return (
    <Field
      label={label} name="password" type="password" autoComplete="new-password"
      minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters.`}
    />
  );
}
