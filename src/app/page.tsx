import type { Metadata } from "next";
import { Suspense } from "react";
import { ArchiveExperience } from "@/components/ArchiveExperience";
import { HomeBootShell } from "@/components/HomeBootShell";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getArchiveImages } from "@/lib/assets";
import { homeGraph } from "@/lib/seoSchema";

/** Image list is static; avoid frequent ISR work. */
export const revalidate = 86400;

export const metadata: Metadata = {
  description:
    "SKMNG photography archive — cinematic frames, composition-led imagery, and the full catalogue.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "SKMNG | TOKYO BASED VISUAL STORYTELLER",
    description:
      "Tokyo based visual storyteller — photography archive, cinematic frames, and image-led work.",
    url: "/",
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
    title: "SKMNG | TOKYO BASED VISUAL STORYTELLER",
    description:
      "Tokyo based visual storyteller — photography archive, cinematic frames, and image-led work.",
    images: [defaultOgImagePath],
  },
};

export default async function Home() {
  const images = await getArchiveImages();
  return (
    <>
      <SrPageIntro
        heading="SKMNG"
        paragraphs={[
          "Tokyo based visual storyteller. Cinematic photography archive and image-led work.",
        ]}
      />
      <JsonLd id="home-jsonld" data={homeGraph(images)} />
      <Suspense fallback={<HomeBootShell />}>
        <ArchiveExperience images={images} />
      </Suspense>
    </>
  );
}
