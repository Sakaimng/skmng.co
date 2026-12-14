import { RootShell } from "@/components/RootShell";
import { buildRootMetadata } from "@/lib/i18n/rootMetadata";
import "../globals.css";

export const metadata = buildRootMetadata("ja");

export default function JapaneseRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <RootShell lang="ja">{children}</RootShell>;
}
