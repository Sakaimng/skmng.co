import { RootShell } from "@/components/RootShell";
import { buildRootMetadata } from "@/lib/i18n/rootMetadata";
import "../globals.css";

export const metadata = buildRootMetadata("en");

export default function EnglishRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <RootShell lang="en">{children}</RootShell>;
}
