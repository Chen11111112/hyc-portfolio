import type { MetadataRoute } from "next";
import { PARTS, partHref } from "@/lib/parts";
import { SITE_URL } from "@/lib/site";

// No lastModified: a build-time date would claim every page changed on every deploy, and crawlers learn to ignore it.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "monthly", priority: 1 },
    ...PARTS.map((p) => ({
      url: `${SITE_URL}${partHref(p.slug)}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
