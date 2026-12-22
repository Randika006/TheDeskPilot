import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { siteUrl } from "@/lib/company-address";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl("/")),
  title: { default: "DeskPilot", template: "%s | DeskPilot" },
  description: "A support desk for your company. Customers report problems in one place, and every one is tracked until it is solved.",
  openGraph: { siteName: "DeskPilot", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
