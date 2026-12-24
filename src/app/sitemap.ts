import type { MetadataRoute } from "next";
import {
  absoluteLocalizedUrl,
  sitemapLanguageAlternates,
} from "@/lib/i18n/seo";
import { SHOP_PUBLIC } from "@/lib/nav";
import { siteUrl } from "@/lib/site";
import { getWorkProjects } from "@/lib/works.server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const projects = await getWorkProjects();

  const entries: MetadataRoute.Sitemap = [
    {
      url: absoluteLocalizedUrl("/", "en"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
      alternates: sitemapLanguageAlternates("/"),
    },
    {
      url: absoluteLocalizedUrl("/", "ja"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
      alternates: sitemapLanguageAlternates("/"),
    },
    {
      url: absoluteLocalizedUrl("/project", "en"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates: sitemapLanguageAlternates("/project"),
    },
    {
      url: absoluteLocalizedUrl("/project", "ja"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates: sitemapLanguageAlternates("/project"),
    },
    ...projects.flatMap((project) => {
      const englishPath = `/project/${encodeURIComponent(project.slug)}`;
      return [
        {
          url: absoluteLocalizedUrl(englishPath, "en"),
          lastModified: now,
          changeFrequency: "monthly" as const,
          priority: 0.7,
          alternates: sitemapLanguageAlternates(englishPath),
        },
        {
          url: absoluteLocalizedUrl(englishPath, "ja"),
          lastModified: now,
          changeFrequency: "monthly" as const,
          priority: 0.7,
          alternates: sitemapLanguageAlternates(englishPath),
        },
      ];
    }),
    {
      url: absoluteLocalizedUrl("/graph", "en"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates: sitemapLanguageAlternates("/graph"),
    },
    {
      url: absoluteLocalizedUrl("/graph", "ja"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates: sitemapLanguageAlternates("/graph"),
    },
    ...(SHOP_PUBLIC
      ? [
          {
            url: `${siteUrl}/shop`,
            lastModified: now,
            changeFrequency: "weekly" as const,
            priority: 0.75,
          },
        ]
      : []),
    {
      url: absoluteLocalizedUrl("/info-contact", "en"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: sitemapLanguageAlternates("/info-contact"),
    },
    {
      url: absoluteLocalizedUrl("/info-contact", "ja"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: sitemapLanguageAlternates("/info-contact"),
    },
  ];

  return entries;
}
