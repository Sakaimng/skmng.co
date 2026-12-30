import type { Metadata } from "next";
import {
  htmlClassName,
  SiteRootBody,
  siteMetadata,
} from "@/components/SiteRootLayout";
import { localeInitScript } from "@/lib/locale";
import { themeInitScript } from "@/lib/theme";

export const metadata: Metadata = siteMetadata;

export default function EnglishRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={htmlClassName()} suppressHydrationWarning>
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
      <SiteRootBody locale="en">{children}</SiteRootBody>
    </html>
  );
}
