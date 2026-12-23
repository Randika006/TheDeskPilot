import type { Metadata } from "next";
import { SignUpPage } from "@/components/auth-pages";

export const metadata: Metadata = { title: "Sign up" };

export default function Page() {
  return (
    <SignUpPage
      title="Set up support for your company"
      intro="Enter your name and email, then type the code we send you. You don't need a password. You will name your company in the next step."
    />
  );
}
