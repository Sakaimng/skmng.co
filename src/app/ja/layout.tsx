import type { Metadata } from "next";
import {
  htmlClassName,
  SiteRootBody,
  siteMetadata,
} from "@/components/SiteRootLayout";
import { localeInitScript } from "@/lib/locale";
import { themeInitScript } from "@/lib/theme";

export const metadata: Metadata = {
  ...siteMetadata,
  openGraph: {
    ...siteMetadata.openGraph,
    locale: "ja_JP",
  },
};

export default function JapaneseRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className={htmlClassName()} suppressHydrationWarning>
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
        <link rel="preconnect" href="https://cdn.inprnt.com" />
      </head>
      <SiteRootBody locale="ja">{children}</SiteRootBody>
    </html>
  );
}
