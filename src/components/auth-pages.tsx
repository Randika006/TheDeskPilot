import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logIn, requestReset, resetPassword, signUp } from "@/app/auth/actions";
import { siteUrl } from "@/lib/company-address";
import { MIN_PASSWORD } from "@/lib/form";
import { ActionForm } from "./action-form";
import { FlightPaths } from "./flight-paths";
import { Field, FormPage, linkStyle, secondaryButton } from "./ui";

export function SignUpPage({ brand, title, intro }: { brand?: string; title: string; intro: string }) {
  return (
    <FormPage brand={brand} title={title} intro={intro}>
      <FlightPaths />
      <ActionForm action={signUp} button="Create account">
        <Field label="Your name" name="full_name" autoComplete="name" maxLength={80} />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <NewPassword label="Password" />
      </ActionForm>
      <p>Already have an account? <Link href="/login" className={linkStyle}>Log in</Link></p>
      <p className="text-sm text-muted">
        By creating an account you accept the <a href={siteUrl("/terms")} className={linkStyle}>terms</a>. See also our <a href={siteUrl("/privacy")} className={linkStyle}>privacy page</a>.
      </p>
    </FormPage>
  );
}

export function LogInPage({ brand, notice }: { brand?: string; notice?: string }) {
  return (
    <FormPage brand={brand} title="Log in" intro={notice}>
      <FlightPaths />
      <ActionForm action={logIn} button="Log in">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
      <p><Link href="/forgot-password" className={linkStyle}>Forgot your password?</Link></p>
      {/* Only a company's own site has a chat. */}
      {brand && <Link href="/chat" className={`w-full ${secondaryButton}`}>Email me a code instead</Link>}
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
