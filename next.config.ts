import type { NextConfig } from "next";

// Instructions to the browser that make some attacks harder.
const securityHeaders = [
  // No other website may show our pages inside its own (clickjacking).
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  // Don't guess file types, and don't tell other sites which page a person came from.
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The browser needs our main domain for the login cookie. It isn't secret.
  env: { NEXT_PUBLIC_ROOT_DOMAIN: process.env.ROOT_DOMAIN || "localhost:3000" },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
