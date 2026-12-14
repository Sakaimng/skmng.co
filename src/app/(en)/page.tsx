import { homeMetadata } from "@/lib/i18n/seo";
import { HomePage } from "@/views/HomePage";

export const revalidate = 86400;

export const metadata = homeMetadata("en");

export default async function EnglishHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <HomePage locale="en" searchParams={searchParams} />;
}
