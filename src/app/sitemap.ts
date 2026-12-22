import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/company-address";

// The pages of the main website that search engines should know.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/signup", "/privacy", "/terms"].map((path) => ({ url: siteUrl(path) }));
}
