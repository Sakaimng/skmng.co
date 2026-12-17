import type { MetadataRoute } from "next";
import { SHOP_PUBLIC } from "@/lib/nav";
import { siteUrl } from "@/lib/site";
import { getWorkProjects } from "@/lib/works.server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl;
  const now = new Date();
  const projects = await getWorkProjects();

  return [
    {
      url: base,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/project`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...projects.map((project) => ({
      url: `${base}/project/${encodeURIComponent(project.slug)}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    {
      url: `${base}/graph`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...(SHOP_PUBLIC
      ? [
          {
            url: `${base}/shop`,
            lastModified: now,
            changeFrequency: "weekly" as const,
            priority: 0.75,
          },
        ]
      : []),
    {
      url: `${base}/info-contact`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    },
  ];
}
