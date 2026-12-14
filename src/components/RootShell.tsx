import { Analytics } from "@vercel/analytics/next";
import Script from "next/script";

import { DeferredGlobalSiteHeader } from "@/components/DeferredGlobalSiteHeader";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PageTransitionProvider } from "@/components/PageTransitionProvider";
import { SeoJsonLd } from "@/components/SeoJsonLd";
import { SrSiteNav } from "@/components/SrOnlySeo";
import { fontVariableClassName } from "@/lib/fonts";
import { localeInitScript } from "@/lib/locale";
import { themeInitScript } from "@/lib/theme";

export function RootShell({
  lang,
  children,
}: {
  lang: "en" | "ja";
  children: React.ReactNode;
}) {
  return (
    <html
      lang={lang}
      className={`dark h-full antialiased ${fontVariableClassName}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full bg-background font-sans text-foreground"
        suppressHydrationWarning
      >
        <Script id="theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <Script id="locale-init" strategy="beforeInteractive">
          {localeInitScript}
        </Script>
        <SeoJsonLd />
        <a className="skip-link" href="#page-content">
          Skip to content
        </a>
        <SrSiteNav />
        <PageTransitionProvider>
          <LocaleProvider>
            <DeferredGlobalSiteHeader />
            <div id="page-content">{children}</div>
          </LocaleProvider>
        </PageTransitionProvider>
        <Analytics />
      </body>
    </html>
  );
}
