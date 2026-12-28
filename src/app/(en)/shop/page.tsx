import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/JsonLd";
import { ShopExperience } from "@/components/ShopExperience";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { inprntShop } from "@/lib/inprnt";
import { SHOP_PUBLIC } from "@/lib/nav";
import { bilingualAlternates } from "@/lib/seoAlternates";
import { defaultOgImagePath, defaultOgImageSize, siteUrl } from "@/lib/site";

export const metadata: Metadata = SHOP_PUBLIC
  ? {
      title: "Shop",
      description:
        "Prints by SKMNG — browse on this site; checkout is handled on INPRNT.",
      alternates: bilingualAlternates("/shop"),
      openGraph: {
        title: "Shop | SKMNG",
        description:
          "Prints by SKMNG — browse on this site; checkout is handled on INPRNT.",
        url: "/shop",
        images: [
          {
            url: defaultOgImagePath,
            width: defaultOgImageSize.width,
            height: defaultOgImageSize.height,
            alt: "SKMNG — shop",
          },
        ],
      },
      twitter: {
        title: "Shop | SKMNG",
        description:
          "Prints by SKMNG — browse on this site; checkout is handled on INPRNT.",
        images: [defaultOgImagePath],
      },
    }
  : {
      title: "Shop",
      robots: { index: false, follow: false },
    };

export default function ShopPage() {
  if (!SHOP_PUBLIC) {
    notFound();
  }

  return (
    <main className="shop-page-main overflow-x-clip bg-background">
      <SrPageIntro
        heading="Shop"
        paragraphs={[
          "Prints by SKMNG. Browse on this site; checkout is handled on INPRNT.",
          "Prints printed and shipped by INPRNT.",
        ]}
      />
      <JsonLd
        id="shop-jsonld"
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Shop — SKMNG",
          url: `${siteUrl}/shop`,
          description:
            "Prints by SKMNG. Browse on this site; checkout is handled on INPRNT.",
          isPartOf: { "@id": `${siteUrl}/#website` },
          about: { "@id": `${siteUrl}/#person` },
          significantLink: inprntShop.galleryUrl,
        }}
      />
      <ShopExperience />
    </main>
  );
}
