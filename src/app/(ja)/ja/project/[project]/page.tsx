import type { Metadata } from "next";

import {
  generateProjectDetailMetadata,
  ProjectDetailPage,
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
  const { project: projectParam } = await params;
  return generateProjectDetailMetadata("ja", projectParam);
}

export default async function JapaneseWorkProjectPage({
  params,
}: WorkProjectPageProps) {
  const { project: projectParam } = await params;
  return <ProjectDetailPage locale="ja" projectParam={projectParam} />;
}
