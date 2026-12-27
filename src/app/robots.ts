import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Rooms are short-lived and marked noindex in their layout, so crawlers may fetch them; the API
// has nothing to index.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
