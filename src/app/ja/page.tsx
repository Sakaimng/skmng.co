import type { Metadata } from "next";
import { ArchiveExperience } from "@/components/ArchiveExperience";
import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { ARCHIVE_LIGHTBOX_IMAGE_QUERY } from "@/lib/archiveLightboxLink";
import { japaneseAlternates } from "@/lib/seoAlternates";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getArchiveImages } from "@/lib/assets";
import { homeGraph } from "@/lib/seoSchema";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: {
    absolute: "SKMNG | 東京を拠点とするビジュアルストーリーテラー",
  },
  description:
    "香港生まれ、東京を拠点とするSKMNG。構図とシルエット、そして何より感情の共鳴を中心に写真を制作している。",
  alternates: japaneseAlternates("/"),
  openGraph: {
    locale: "ja_JP",
    title: "SKMNG | 東京を拠点とするビジュアルストーリーテラー",
    description:
      "香港生まれ、東京を拠点とするSKMNG。写真アーカイブとイメージを軸にした作品。",
    url: "/ja",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — 写真",
      },
    ],
  },
  twitter: {
    title: "SKMNG | 東京を拠点とするビジュアルストーリーテラー",
    description:
      "香港生まれ、東京を拠点とするSKMNG。写真アーカイブとビジュアルポートフォリオ。",
    images: [defaultOgImagePath],
  },
};

export default async function JapaneseHome({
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
          "香港生まれ、東京を拠点とするSKMNG。構図とシルエット、そして何より感情の共鳴を中心に写真を制作している。",
        ]}
      />
      <JsonLd id="home-jsonld-ja" data={homeGraph(images, "ja")} />
      <ArchiveExperience images={images} initialImageId={initialImageId} />
    </>
  );
}
