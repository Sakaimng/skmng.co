import { JsonLd } from "@/components/JsonLd";
import type { RouteLocale } from "@/lib/i18n/routing";
import { siteGraph } from "@/lib/seoSchema";

/**
 * Site-wide JSON-LD graph (WebSite + Person) with stable `@id`s. Per-page
 * graphs reference these nodes by `@id` rather than redefining them.
 */
export function SeoJsonLd({ locale = "en" }: { locale?: RouteLocale }) {
  return <JsonLd id="seo-jsonld" data={siteGraph(locale)} />;
}
