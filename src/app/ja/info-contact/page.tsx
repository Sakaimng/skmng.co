import type { Metadata } from "next";
import { InfoContactContent } from "@/components/InfoContactContent";
import { InfoExperience } from "@/components/InfoExperience";
import { JsonLd } from "@/components/JsonLd";
import { japaneseAlternates } from "@/lib/seoAlternates";
import { infoGraph } from "@/lib/seoSchema";
import { portraitOgImagePath, portraitOgImageSize } from "@/lib/site";

export const metadata: Metadata = {
  title: "インフォ",
  description:
    "香港生まれ、東京を拠点とするSKMNG。Instagram、メール、単焦点レンズについて。",
  alternates: japaneseAlternates("/info-contact"),
  openGraph: {
    locale: "ja_JP",
    title: "インフォ | SKMNG",
    description:
      "バイオグラフィー、Instagram、メール、東京のSKMNGへの連絡先。",
    url: "/ja/info-contact",
    images: [
      {
        url: portraitOgImagePath,
        width: portraitOgImageSize.width,
        height: portraitOgImageSize.height,
        alt: "SKMNG — ポートレート",
      },
    ],
  },
  twitter: {
    title: "インフォ | SKMNG",
    description:
      "バイオグラフィー、Instagram、メール、東京のSKMNGへの連絡先。",
    images: [portraitOgImagePath],
  },
};

export default function JapaneseInfoContactPage() {
  return (
    <main className="h-[100dvh] overflow-hidden bg-background">
      <JsonLd id="info-jsonld-ja" data={infoGraph("ja")} />
      <InfoExperience>
        <InfoContactContent />
      </InfoExperience>
    </main>
  );
}
