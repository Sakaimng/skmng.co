import { infoMetadata } from "@/lib/i18n/seo";
import { InfoContactPageView } from "@/views/InfoContactPage";

export const metadata = infoMetadata("en");

export default function EnglishInfoContactPage() {
  return <InfoContactPageView locale="en" />;
}
