import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { WorkExperience } from "@/components/WorkExperience";
import { projectPageGraph } from "@/lib/seoSchema";
import { getWorkProject, getWorkProjects } from "@/lib/works.server";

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
  const project = await getWorkProject(projectParam);

  if (!project) {
    return { title: "Project" };
  }

  const canonical = `/project/${encodeURIComponent(project.slug)}`;
  const description = `${project.title} — ${project.category.toLowerCase()} photography project by SKMNG, Tokyo-based visual storyteller.`;

  return {
    title: project.title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${project.title} | SKMNG`,
      description,
      url: canonical,
      images: [
        {
          url: project.thumbnailUrl,
          ...(project.images[0]?.width && project.images[0]?.height
            ? {
                width: project.images[0].width,
                height: project.images[0].height,
              }
            : {}),
          alt: `${project.title} — SKMNG`,
        },
      ],
    },
    twitter: {
      title: `${project.title} | SKMNG`,
      description,
      images: [project.thumbnailUrl],
    },
  };
}

export default async function WorkProjectPage({ params }: WorkProjectPageProps) {
  const { project: projectParam } = await params;
  const [projects, project] = await Promise.all([
    getWorkProjects(),
    getWorkProject(projectParam),
  ]);

  if (!project) notFound();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-transparent">
      <JsonLd id="project-jsonld" data={projectPageGraph(project)} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={project.slug} />
      </Suspense>
    </main>
  );
}
