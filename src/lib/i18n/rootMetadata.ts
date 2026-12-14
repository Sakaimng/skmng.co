import type { Metadata } from "next";

import {
  alternateOgLocale,
  ogLocaleForRouteLocale,
  type RouteLocale,
} from "@/lib/i18n/routing";
import { getSeoCopy } from "@/lib/i18n/seo";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";
import faviconDark from "@/app/skmng.coFaviconDarkMode.png";
import faviconLight from "@/app/skmng.coFaviconLightMode.png";

export function buildRootMetadata(locale: RouteLocale): Metadata {
  const copy = getSeoCopy(locale);
  const homePath = locale === "ja" ? "/ja" : "/";

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: copy.siteTitle,
      template: "%s | SKMNG",
    },
    description: copy.siteDescription,
    applicationName: "SKMNG",
    authors: [{ name: "SKMNG", url: siteUrl }],
    creator: "SKMNG",
    publisher: "SKMNG",
    keywords: [...copy.keywords],
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    icons: {
      icon: [
        {
          url: faviconLight.src,
          type: "image/png",
          media: "(prefers-color-scheme: light)",
        },
        {
          url: faviconDark.src,
          type: "image/png",
          media: "(prefers-color-scheme: dark)",
        },
        { url: faviconDark.src, type: "image/png" },
      ],
    },
    openGraph: {
      type: "website",
      locale: ogLocaleForRouteLocale(locale),
      alternateLocale: [alternateOgLocale(locale)],
      url: homePath,
      siteName: "SKMNG",
      title: copy.siteTitle,
      description: copy.siteOgDescription,
      images: [
        {
          url: defaultOgImagePath,
          width: defaultOgImageSize.width,
          height: defaultOgImageSize.height,
          alt: locale === "ja" ? "SKMNG——写真" : "SKMNG — photography",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.siteTitle,
      description: copy.siteTwitterDescription,
      images: [defaultOgImagePath],
    },
  };
}
