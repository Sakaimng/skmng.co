import { ArchiveExperience } from "@/components/ArchiveExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { ARCHIVE_LIGHTBOX_IMAGE_QUERY } from "@/lib/archiveLightboxLink";
import type { RouteLocale } from "@/lib/i18n/routing";
import { getSeoCopy } from "@/lib/i18n/seo";
import { getArchiveImages } from "@/lib/assets";
import { homeGraph } from "@/lib/seoSchema";

export async function HomePage({
  locale,
  searchParams,
}: {
  locale: RouteLocale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const images = await getArchiveImages();
  const sp = await searchParams;
  const raw = sp[ARCHIVE_LIGHTBOX_IMAGE_QUERY];
  const initialImageId =
    typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? null) : null;
  const copy = getSeoCopy(locale);

  return (
    <>
      <SrPageIntro
        heading={copy.homeSrHeading}
        paragraphs={[copy.homeSrParagraph]}
      />
      <JsonLd id="home-jsonld" data={homeGraph(images, locale)} />
      {/* No Suspense around the experience — useSearchParams lives in a child
          so the branded preloader can SSR and finish without remounting. */}
      <ArchiveExperience images={images} initialImageId={initialImageId} />
    </>
  );
}
