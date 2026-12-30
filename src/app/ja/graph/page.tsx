import type { Metadata } from "next";

import { GraphExperience } from "@/components/GraphExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { getGraphPosters } from "@/lib/graph.server";
import { japaneseAlternates } from "@/lib/seoAlternates";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "グラフィック",
  description:
    "SKMNGによるグラフィックデザインとポスター作品。印刷されたシートの展示。",
  alternates: japaneseAlternates("/graph"),
  openGraph: {
    locale: "ja_JP",
    title: "グラフィック | SKMNG",
    description: "SKMNGによるポスターとグラフィックデザインの展示。",
    url: "/ja/graph",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — グラフィック",
      },
    ],
  },
  twitter: {
    title: "グラフィック | SKMNG",
    description: "SKMNGによるポスターとグラフィックデザインの展示。",
    images: [defaultOgImagePath],
  },
};

export default async function JapaneseGraphPage() {
  const posters = await getGraphPosters();
  const og = posters[0];

  return (
    <main className="graph-page overflow-x-hidden overflow-y-hidden bg-background">
      {og ? (
        <link rel="preload" as="image" href={og.displaySrc} />
      ) : null}
      <SrPageIntro
        heading="グラフィック"
        paragraphs={[
          "SKMNGによるグラフィックデザインとポスター作品。連続する展示としてご覧ください。",
        ]}
      />
      <JsonLd
        id="graph-jsonld-ja"
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "グラフィック — SKMNG",
          url: `${siteUrl}/ja/graph`,
          inLanguage: "ja",
          description: "SKMNGによるグラフィックデザインとポスター作品。",
          hasPart: posters.map((poster, index) => ({
            "@type": "VisualArtwork",
            position: index + 1,
            name: poster.title,
            image: `${siteUrl}${poster.src}`,
            artMedium: "Poster",
          })),
          ...(og
            ? {
                primaryImageOfPage: {
                  "@type": "ImageObject",
                  url: `${siteUrl}${og.src}`,
                  width: og.width,
                  height: og.height,
                },
              }
            : {}),
        }}
      />
      <GraphExperience posters={posters} />
    </main>
  );
}
