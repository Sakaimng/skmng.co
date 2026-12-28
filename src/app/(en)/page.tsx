import type { Metadata } from "next";
import { ArchiveExperience } from "@/components/ArchiveExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { ARCHIVE_LIGHTBOX_IMAGE_QUERY } from "@/lib/archiveLightboxLink";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getArchiveImages } from "@/lib/assets";
import { homeGraph } from "@/lib/seoSchema";
import { bilingualAlternates } from "@/lib/seoAlternates";

/** Image list is static; avoid frequent ISR work. */
export const revalidate = 86400;

export const metadata: Metadata = {
  description:
    "SKMNG photography archive — cinematic frames, composition-led imagery, and the full catalogue.",
  alternates: bilingualAlternates("/"),
  openGraph: {
    title: "SKMNG | Tokyo-based visual storyteller",
    description:
      "Tokyo-based visual storyteller — photography archive, cinematic frames, and image-led work.",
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
    title: "SKMNG | Tokyo-based visual storyteller",
    description:
      "Tokyo-based visual storyteller — photography archive, cinematic frames, and image-led work.",
    images: [defaultOgImagePath],
  },
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const images = await getArchiveImages();
  const sp = await searchParams;
  const raw = sp[ARCHIVE_LIGHTBOX_IMAGE_QUERY];
  const initialImageId =
    typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? null) : null;

  return (
    <>
      <SrPageIntro
        heading="SKMNG"
        paragraphs={[
          "Tokyo-based visual storyteller. Cinematic photography archive and image-led work.",
        ]}
      />
      <JsonLd id="home-jsonld" data={homeGraph(images)} />
      {/* No Suspense around the experience — useSearchParams lives in a child
          so the branded preloader can SSR and finish without remounting. */}
      <ArchiveExperience images={images} initialImageId={initialImageId} />
    </>
  );
}
