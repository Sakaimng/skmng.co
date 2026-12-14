import { GraphExperience } from "@/components/GraphExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { getGraphPosters } from "@/lib/graph.server";
import type { RouteLocale } from "@/lib/i18n/routing";
import { localizePath } from "@/lib/i18n/routing";
import { getSeoCopy } from "@/lib/i18n/seo";
import { absoluteUrl, siteUrl } from "@/lib/site";

export async function GraphPageView({ locale }: { locale: RouteLocale }) {
  const posters = await getGraphPosters();
  const og = posters[0];
  const copy = getSeoCopy(locale);
  const path = localizePath("/graph", locale);

  return (
    <main className="graph-page overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading={copy.graphTitle}
        paragraphs={[copy.graphSrParagraph]}
      />
      <JsonLd
        id="graph-jsonld"
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: copy.graphJsonLdName,
          url: absoluteUrl(path),
          description: copy.graphJsonLdDescription,
          inLanguage: locale === "ja" ? "ja" : "en",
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
