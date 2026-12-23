import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Superadmin", template: "%s | Superadmin" },
  robots: { index: false },
};

export default function PlatformLayout({ children }: LayoutProps<"/platform">) {
  return children;
}
