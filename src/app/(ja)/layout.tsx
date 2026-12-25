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
        <RootProviders locale="ja">{children}</RootProviders>
      </body>
    </html>
  );
}
