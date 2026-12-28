import type { MetadataRoute } from "next";
import { SHOP_PUBLIC } from "@/lib/nav";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Password-gated journal — keep index and article routes out of crawl budgets.
      // Shop stays private until SHOP_PUBLIC is flipped on.
      disallow: [
        "/journal",
        "/journal/",
        "/ja/journal",
        "/ja/journal/",
        ...(SHOP_PUBLIC ? [] : ["/shop", "/shop/", "/ja/shop", "/ja/shop/"]),
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl.replace(/^https?:\/\//, ""),
  };
}
