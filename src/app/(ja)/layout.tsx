import Script from "next/script";

import { RootProviders } from "@/components/RootProviders";
import { fontVariableClassName } from "@/lib/fonts";
import { buildRootMetadata } from "@/lib/i18n/rootMetadata";
import { localeInitScript } from "@/lib/locale";
import { themeInitScript } from "@/lib/theme";
import "../globals.css";

export const metadata = buildRootMetadata("ja");

export default function JapaneseRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`dark h-full antialiased ${fontVariableClassName}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full bg-background font-sans text-foreground"
        suppressHydrationWarning
      >
        {/* beforeInteractive must live in the root layout file itself. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <Script id="locale-init" strategy="beforeInteractive">
          {localeInitScript}
        </Script>
        <RootProviders>{children}</RootProviders>
      </body>
    </html>
  );
}
