import type { Metadata } from "next";
import { SignUpPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Sign up" };

export default function Page() {
  return (
    <SignUpPage
      brand="DeskPilot"
      title="Set up support for your company"
      intro="First create your own account. You will name your company in the next step."
    />
  );
}
