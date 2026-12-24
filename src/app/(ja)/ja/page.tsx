import { homeMetadata } from "@/lib/i18n/seo";
import { HomePage } from "@/views/HomePage";

export const revalidate = 86400;

export const metadata = homeMetadata("ja");

export default async function JapaneseHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <HomePage locale="ja" searchParams={searchParams} />;
}
