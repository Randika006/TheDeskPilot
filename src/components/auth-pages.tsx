import Link from "next/link";
import { logIn, signUp } from "@/app/auth/actions";
import { siteUrl } from "@/lib/company-address";
import { ActionForm } from "./action-form";
import { Field, FormPage, linkStyle } from "./ui";

export function SignUpPage({ brand, title, intro }: { brand?: string; title: string; intro: string }) {
  return (
    <FormPage brand={brand} title={title} intro={intro}>
      <ActionForm action={signUp} button="Create account">
        <Field label="Your name" name="full_name" autoComplete="name" maxLength={80} />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." />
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
      <ActionForm action={logIn} button="Log in">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
      <p>New here? <Link href="/signup" className={linkStyle}>Create an account</Link></p>
    </FormPage>
  );
}
