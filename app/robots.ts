import type { MetadataRoute } from "next";
import { getPublicConfig } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const { siteUrl } = getPublicConfig();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api", "/my-library", "/account"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
