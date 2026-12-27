import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Only the home page: rooms are temporary and not meant to be found by search
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL, changeFrequency: "monthly", priority: 1 }];
}
