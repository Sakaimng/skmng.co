import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { BackgroundAudioProvider } from "@/components/BackgroundAudioProvider";
import { DeferredGlobalSiteHeader } from "@/components/DeferredGlobalSiteHeader";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PageTransitionProvider } from "@/components/PageTransitionProvider";
import { SeoJsonLd } from "@/components/SeoJsonLd";
import { SrSiteNav } from "@/components/SrOnlySeo";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";
import { themeInitScript } from "@/lib/theme";
import { localeInitScript } from "@/lib/locale";
import faviconDark from "./skmng.coFaviconDarkMode.png";
import faviconLight from "./skmng.coFaviconLightMode.png";
import "./globals.css";

const siteTitle = "SKMNG | TOKYO BASED VISUAL STORYTELLER";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: "%s | SKMNG",
  },
  description:
    "SKMNG — Tokyo based visual storyteller. Cinematic photography archive and image-led work.",
  applicationName: "SKMNG",
  authors: [{ name: "SKMNG", url: siteUrl }],
  creator: "SKMNG",
  publisher: "SKMNG",
  keywords: [
    "SKMNG",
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
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "SKMNG",
    title: siteTitle,
    description:
      "Tokyo based visual storyteller — photography archive, work, and info.",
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
      "Tokyo based visual storyteller — photography archive and visual portfolio.",
    images: [defaultOgImagePath],
  },
  other: {
    "p:domain_verify": "4783b5e8e0c07df3a8cb10535cf48683",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="dark h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        {/*
          Blocking inline boot scripts (theme + locale) must run before paint.
          Use raw <script> in <head> — next/script beforeInteractive still emits
          a <script> React warns about during client render in Next 16 / React 19.
        */}
        <script
          id="theme-init"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <script
          id="locale-init"
          dangerouslySetInnerHTML={{ __html: localeInitScript }}
        />
      </head>
      <body
        className="min-h-full bg-background font-sans text-foreground"
        suppressHydrationWarning
      >
        <SeoJsonLd />
        <a className="skip-link" href="#page-content">
          Skip to content
        </a>
        <SrSiteNav />
        <PageTransitionProvider>
          <LocaleProvider>
            <BackgroundAudioProvider />
            <DeferredGlobalSiteHeader />
            <div id="page-content">{children}</div>
          </LocaleProvider>
        </PageTransitionProvider>
        <Analytics />
      </body>
    </html>
  );
}
