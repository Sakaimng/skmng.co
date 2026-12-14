import { projectIndexMetadata } from "@/lib/i18n/seo";
import { ProjectIndexPage } from "@/views/ProjectIndexPage";

export const revalidate = 86400;

export const metadata = projectIndexMetadata("en");

export default async function EnglishProjectPage() {
  return <ProjectIndexPage locale="en" />;
}
