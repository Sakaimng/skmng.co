import { infoMetadata } from "@/lib/i18n/seo";
import { InfoContactPageView } from "@/views/InfoContactPage";

export const metadata = infoMetadata("ja");

export default function JapaneseInfoContactPage() {
  return <InfoContactPageView locale="ja" />;
}
