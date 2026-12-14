import { graphMetadata } from "@/lib/i18n/seo";
import { GraphPageView } from "@/views/GraphPage";

export const revalidate = 86400;

export const metadata = graphMetadata("en");

export default async function EnglishGraphPage() {
  return <GraphPageView locale="en" />;
}
