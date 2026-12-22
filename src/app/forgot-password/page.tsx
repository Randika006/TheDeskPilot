import type { Metadata } from "next";
import { ForgotPasswordPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function Page() {
  return <ForgotPasswordPage />;
}
