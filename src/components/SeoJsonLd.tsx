import { JsonLd } from "@/components/JsonLd";
import { siteGraph, type SeoLocale } from "@/lib/seoSchema";

/**
 * Site-wide JSON-LD graph (WebSite + Person) with stable `@id`s. Per-page
 * graphs reference these nodes by `@id` rather than redefining them.
 */
export function SeoJsonLd({ locale = "en" }: { locale?: SeoLocale }) {
  return <JsonLd id="seo-jsonld" data={siteGraph(locale)} />;
}
