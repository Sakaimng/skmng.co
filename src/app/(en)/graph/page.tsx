import type { Metadata } from "next";

import { GraphExperience } from "@/components/GraphExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { getGraphPosters } from "@/lib/graph.server";
import { bilingualAlternates } from "@/lib/seoAlternates";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Graph",
  description:
    "Graphic design and poster work by SKMNG — an immersive exhibition of printed sheets.",
  alternates: bilingualAlternates("/graph"),
  openGraph: {
    title: "Graph | SKMNG",
    description: "Poster and graphic design exhibition by SKMNG.",
    url: "/graph",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — graph",
      },
    ],
  },
  twitter: {
    title: "Graph | SKMNG",
    description: "Poster and graphic design exhibition by SKMNG.",
    images: [defaultOgImagePath],
  },
};

export default async function GraphPage() {
  const posters = await getGraphPosters();
  const og = posters[0];

  return (
    <main className="graph-page overflow-x-hidden overflow-y-hidden bg-background">
      {og ? (
        <link rel="preload" as="image" href={og.displaySrc} />
      ) : null}
      <SrPageIntro
        heading="Graph"
        paragraphs={[
          "Graphic design and poster work by SKMNG — view as a continuous exhibition.",
        ]}
      />
      <JsonLd
        id="graph-jsonld"
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Graph — SKMNG",
          url: `${siteUrl}/graph`,
          description:
            "Graphic design and poster work by SKMNG.",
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
