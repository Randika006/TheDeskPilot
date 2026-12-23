import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/ui";
import { getPlatformAccess } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { checkAppCode } from "../actions";
import { AppCode, AppSetup } from "./app-setup";

export const metadata: Metadata = { title: "Second step" };

// The second step of the superadmin's login: a code from an authenticator app.
export default async function CodePage() {
  const access = await getPlatformAccess();
  if (access === "none") notFound();
  if (access === "open") redirect("/platform");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(`Could not check your authenticator app: ${error.message}`);
  const app = data.totp[0]; // only finished setups are in this list

  return app ? (
    <FormPage title="Enter your code" intro="Open your authenticator app and type the 6-digit code for DeskPilot.">
      <ActionForm action={checkAppCode} button="Open the panel"><AppCode factorId={app.id} /></ActionForm>
    </FormPage>
  ) : (
    <FormPage title="Set up the second step" intro="The superadmin panel needs more than a password. You need an authenticator app on your phone, for example Google Authenticator or Microsoft Authenticator.">
      <AppSetup />
    </FormPage>
  );
}
