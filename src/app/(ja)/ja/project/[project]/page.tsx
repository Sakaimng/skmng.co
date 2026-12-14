import type { Metadata } from "next";

import {
  ProjectDetailPage,
  generateProjectDetailMetadata,
} from "@/views/ProjectDetailPage";
import { getWorkProjects } from "@/lib/works.server";

export const revalidate = 86400;

type WorkProjectPageProps = {
  params: Promise<{ project: string }>;
};

export async function generateStaticParams() {
  const projects = await getWorkProjects();
  return projects.map((project) => ({ project: project.slug }));
}

export async function generateMetadata({
  params,
}: WorkProjectPageProps): Promise<Metadata> {
  const { project } = await params;
  return generateProjectDetailMetadata("ja", project);
}

export default async function JapaneseWorkProjectPage({
  params,
}: WorkProjectPageProps) {
  const { project } = await params;
  return <ProjectDetailPage locale="ja" projectParam={project} />;
}
