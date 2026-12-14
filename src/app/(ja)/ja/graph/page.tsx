import { graphMetadata } from "@/lib/i18n/seo";
import { GraphPageView } from "@/views/GraphPage";

export const revalidate = 86400;

export const metadata = graphMetadata("ja");

export default async function JapaneseGraphPage() {
  return <GraphPageView locale="ja" />;
}
