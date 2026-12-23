"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { getPlatformAccess, requirePlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";

// The database checks again that the person is a superadmin and used a code.

export async function setPaused(_: FormState, form: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const isPaused = form.get("is_paused") === "yes";
  const reason = String(form.get("reason") ?? "").trim();
  if (isPaused && (reason.length < 5 || reason.length > 300)) return { error: "Give a reason with 5 to 300 characters." };
  if (isPaused && form.get("confirm") !== "on") return { error: "Tick the box to confirm." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_set_paused", {
    p_company_id: String(form.get("id")), p_is_paused: isPaused, p_reason: isPaused ? reason : null,
  });
  if (error) return { error: "The change could not be saved." };

  refresh();
  return {};
}

export async function setAI(_: FormState, form: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_set_ai", {
    p_company_id: String(form.get("id")), p_is_enabled: form.get("is_enabled") === "yes",
  });
  if (error) return { error: "The change could not be saved." };

  refresh();
  return { message: form.get("is_enabled") === "yes" ? "The AI is on again." : "The AI is now off for this company." };
}

export type Setup = { id: string; picture: string; secret: string } | { error: string };

// The first time: gives the picture that the authenticator app scans.
export async function startSetup(): Promise<Setup> {
  if ((await getPlatformAccess()) === "none") return { error: "Please log in again." };
  const supabase = await createClient();

  // Remove unfinished attempts. A finished one can't be replaced here.
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { error: "The setup could not start. Please try again." };
  if (factors.totp.length > 0) return { error: "An app is already set up. Refresh the page and use its code." };
  for (const factor of factors.all) await supabase.auth.mfa.unenroll({ factorId: factor.id });

  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "DeskPilot", friendlyName: "Superadmin" });
  if (error) {
    console.error("Could not start the two-step login:", error.message);
    return { error: "The setup could not start. Please try again." };
  }
  return { id: data.id, picture: data.totp.qr_code, secret: data.totp.secret };
}

// The right code raises this login to the second level ("aal2").
export async function checkAppCode(_: FormState, form: FormData): Promise<FormState> {
  if ((await getPlatformAccess()) === "none") return { error: "Please log in again." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: String(form.get("factor_id")), code: String(form.get("code") ?? "").replaceAll(" ", ""),
  });
  if (error) return { error: "That code is wrong. Wait for the next one in your app and try again." };

  redirect("/platform");
}
