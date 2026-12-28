import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { BackgroundAudioProvider } from "@/components/BackgroundAudioProvider";
import { DeferredGlobalSiteHeader } from "@/components/DeferredGlobalSiteHeader";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PageTransitionProvider } from "@/components/PageTransitionProvider";
import { SeoJsonLd } from "@/components/SeoJsonLd";
import { SkipLink } from "@/components/SkipLink";
import { SrSiteNav } from "@/components/SrOnlySeo";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";
import faviconDark from "@/app/skmng.coFaviconDarkMode.png";
import faviconLight from "@/app/skmng.coFaviconLightMode.png";
import "@/app/globals.css";
import type { SeoLocale } from "@/lib/seoSchema";

const siteTitle = "SKMNG | Tokyo-based visual storyteller";

export const siteMetadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: "%s | SKMNG",
  },
  description:
    "SKMNG — Tokyo-based visual storyteller. Cinematic photography archive and image-led work by Kai Ming Wong.",
  applicationName: "SKMNG",
  authors: [{ name: "Kai Ming Wong", url: siteUrl }],
  creator: "Kai Ming Wong",
  publisher: "SKMNG",
  keywords: [
    "SKMNG",
    "Kai Ming Wong",
    "WONG KAI MING",
    "photography",
    "Tokyo photographer",
    "visual storyteller",
    "cinematic photography",
    "photography portfolio",
  ],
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
    apple: [{ url: "/apple-icon.png", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: "/",
    siteName: "SKMNG",
    title: siteTitle,
    description:
      "Tokyo-based visual storyteller — photography archive, work, and info.",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — photography",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description:
      "Tokyo-based visual storyteller — photography archive and visual portfolio.",
    images: [defaultOgImagePath],
  },
  other: {
    "p:domain_verify": "4783b5e8e0c07df3a8cb10535cf48683",
  },
};

export function SiteRootBody({
  children,
  locale,
}: Readonly<{
  children: React.ReactNode;
  locale: SeoLocale;
}>) {
  return (
    <body
      className="min-h-full bg-background font-sans text-foreground"
      suppressHydrationWarning
    >
      <SeoJsonLd locale={locale} />
      <SrSiteNav />
      <PageTransitionProvider>
        <LocaleProvider>
          <SkipLink />
          <BackgroundAudioProvider />
          <DeferredGlobalSiteHeader />
          <div id="page-content" tabIndex={-1}>
            {children}
          </div>
        </LocaleProvider>
      </PageTransitionProvider>
      {process.env.VERCEL ? (
        <>
          <Analytics />
          <SpeedInsights />
        </>
      ) : null}
    </body>
  );
}

export function htmlClassName() {
  return "dark h-full antialiased";
}
