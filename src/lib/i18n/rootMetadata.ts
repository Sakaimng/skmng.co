import type { Metadata } from "next";

import {
  alternateOgLocale,
  ogLocaleForRouteLocale,
  type RouteLocale,
} from "@/lib/i18n/routing";
import { getSeoCopy } from "@/lib/i18n/seo";
import { defaultOgImagePath, defaultOgImageSize, profile, siteUrl } from "@/lib/site";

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
    authors: [
      { name: profile.legalName, url: siteUrl },
      { name: profile.name, url: siteUrl },
    ],
    creator: profile.legalName,
    publisher: profile.name,
    keywords: [...copy.keywords],
    manifest: "/manifest.webmanifest",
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
        { url: "/favicon.ico", sizes: "any" },
        {
          url: "/favicon-light-32.png",
          type: "image/png",
          sizes: "32x32",
          media: "(prefers-color-scheme: light)",
        },
        {
          url: "/favicon-dark-32.png",
          type: "image/png",
          sizes: "32x32",
          media: "(prefers-color-scheme: dark)",
        },
        { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
        { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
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
          alt: copy.ogAltPhotography,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.siteTitle,
      description: copy.siteTwitterDescription,
      images: [defaultOgImagePath],
    },
    other: {
      "p:domain_verify": "4783b5e8e0c07df3a8cb10535cf48683",
    },
  };
}
