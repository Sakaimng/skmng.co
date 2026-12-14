import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { WorkExperience } from "@/components/WorkExperience";
import type { RouteLocale } from "@/lib/i18n/routing";
import { projectDetailMetadata } from "@/lib/i18n/seo";
import { projectPageGraph } from "@/lib/seoSchema";
import { getWorkProject, getWorkProjects } from "@/lib/works.server";

export async function generateProjectDetailMetadata(
  locale: RouteLocale,
  projectParam: string,
) {
  const project = await getWorkProject(projectParam);
  if (!project) {
    return { title: locale === "ja" ? "プロジェクト" : "Project" };
  }

  return projectDetailMetadata(locale, {
    slug: project.slug,
    title: project.title,
    category: project.category,
    thumbnailUrl: project.thumbnailUrl,
    width: project.images[0]?.width,
    height: project.images[0]?.height,
  });
}

export async function ProjectDetailPage({
  locale,
  projectParam,
}: {
  locale: RouteLocale;
  projectParam: string;
}) {
  const [projects, project] = await Promise.all([
    getWorkProjects(),
    getWorkProject(projectParam),
  ]);

  if (!project) notFound();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-transparent">
      <JsonLd
        id="project-jsonld"
        data={projectPageGraph(project, locale)}
      />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={project.slug} />
      </Suspense>
    </main>
  );
}
