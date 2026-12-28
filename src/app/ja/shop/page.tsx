import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/JsonLd";
import { ShopExperience } from "@/components/ShopExperience";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { inprntShop } from "@/lib/inprnt";
import { SHOP_PUBLIC } from "@/lib/nav";
import { japaneseAlternates } from "@/lib/seoAlternates";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";

export const metadata: Metadata = SHOP_PUBLIC
  ? {
      title: "ショップ",
      description:
        "SKMNGのプリント。閲覧はこのサイトで、決済はINPRNTで行います。",
      alternates: japaneseAlternates("/shop"),
      openGraph: {
        locale: "ja_JP",
        title: "ショップ | SKMNG",
        description:
          "SKMNGのプリント。閲覧はこのサイトで、決済はINPRNTで行います。",
        url: "/ja/shop",
        images: [
          {
            url: defaultOgImagePath,
            width: defaultOgImageSize.width,
            height: defaultOgImageSize.height,
            alt: "SKMNG — ショップ",
          },
        ],
      },
      twitter: {
        title: "ショップ | SKMNG",
        description:
          "SKMNGのプリント。閲覧はこのサイトで、決済はINPRNTで行います。",
        images: [defaultOgImagePath],
      },
    }
  : {
      title: "ショップ",
      robots: { index: false, follow: false },
    };

export default function JapaneseShopPage() {
  if (!SHOP_PUBLIC) {
    notFound();
  }

  return (
    <main className="shop-page-main overflow-x-clip bg-background">
      <SrPageIntro
        heading="ショップ"
        paragraphs={[
          "SKMNGのプリント。閲覧はこのサイトで、決済はINPRNTで行います。",
          "プリントの印刷・配送はINPRNTが行います。",
        ]}
      />
      <JsonLd
        id="shop-jsonld-ja"
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "ショップ — SKMNG",
          url: `${siteUrl}/ja/shop`,
          inLanguage: "ja",
          description:
            "SKMNGのプリント。閲覧はこのサイトで、決済はINPRNTで行います。",
          isPartOf: { "@id": `${siteUrl}/#website` },
          about: { "@id": `${siteUrl}/#person` },
          significantLink: inprntShop.galleryUrl,
        }}
      />
      <ShopExperience />
    </main>
  );
}
