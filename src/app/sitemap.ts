import type { MetadataRoute } from "next";
import { SHOP_PUBLIC } from "@/lib/nav";
import { siteUrl } from "@/lib/site";
import { getWorkProjects } from "@/lib/works.server";

function bilingualEntry(
  path: string,
  opts: {
    lastModified: Date;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  },
): MetadataRoute.Sitemap {
  const en = path === "/" ? siteUrl : `${siteUrl}${path}`;
  const ja = path === "/" ? `${siteUrl}/ja` : `${siteUrl}/ja${path}`;
  const languages = { en, ja, "x-default": en };
  return [
    { url: en, ...opts, alternates: { languages } },
    { url: ja, ...opts, alternates: { languages } },
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const projects = await getWorkProjects();

  return [
    ...bilingualEntry("/", {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    }),
    ...bilingualEntry("/series", {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
    ...projects.flatMap((project) =>
      bilingualEntry(`/series/${encodeURIComponent(project.slug)}`, {
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.7,
      }),
    ),
    ...bilingualEntry("/graph", {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
    ...(SHOP_PUBLIC
      ? bilingualEntry("/shop", {
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.75,
        })
      : []),
    ...bilingualEntry("/info-contact", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    }),
  ];
}
