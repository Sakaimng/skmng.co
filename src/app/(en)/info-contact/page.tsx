import type { Metadata } from "next";
import { InfoContactContent } from "@/components/InfoContactContent";
import { InfoExperience } from "@/components/InfoExperience";
import { JsonLd } from "@/components/JsonLd";
import { infoGraph } from "@/lib/seoSchema";
import { bilingualAlternates } from "@/lib/seoAlternates";
import { portraitOgImagePath, portraitOgImageSize } from "@/lib/site";

export const metadata: Metadata = {
  title: "Info",
  description:
    "About SKMNG — Hong Kong–born, Tokyo-based visual storyteller. Instagram, email, and prime lenses.",
  alternates: bilingualAlternates("/info-contact"),
  openGraph: {
    title: "Info | SKMNG",
    description:
      "Biography, Instagram, email, and how to reach SKMNG in Tokyo.",
    url: "/info-contact",
    images: [
      {
        url: portraitOgImagePath,
        width: portraitOgImageSize.width,
        height: portraitOgImageSize.height,
        alt: "SKMNG — portrait",
      },
    ],
  },
  twitter: {
    title: "Info | SKMNG",
    description:
      "Biography, Instagram, email, and how to reach SKMNG in Tokyo.",
    images: [portraitOgImagePath],
  },
};

export default function InfoContactPage() {
  return (
    <main className="h-[100dvh] overflow-hidden bg-background">
      <JsonLd id="info-jsonld" data={infoGraph()} />
      <InfoExperience>
        <InfoContactContent />
      </InfoExperience>
    </main>
  );
}
