import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import { bilingualAlternates } from "@/lib/seoAlternates";
import { projectPageGraph } from "@/lib/seoSchema";
import { getWorkProject, getWorkProjects } from "@/lib/works.server";

export const revalidate = 86400;

type SeriesPageProps = {
  params: Promise<{ series: string }>;
};

export async function generateStaticParams() {
  const projects = await getWorkProjects();
  return projects.map((project) => ({ series: project.slug }));
}

export async function generateMetadata({
  params,
}: SeriesPageProps): Promise<Metadata> {
  const { series: seriesParam } = await params;
  const project = await getWorkProject(seriesParam);

  if (!project) {
    return { title: "Series" };
  }

  const canonical = `/series/${encodeURIComponent(project.slug)}`;
  const description = `${project.title} — ${project.category.toLowerCase()} photography series by SKMNG, Tokyo-based visual storyteller.`;

  return {
    title: project.title,
    description,
    alternates: bilingualAlternates(canonical),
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

export default async function SeriesDetailPage({ params }: SeriesPageProps) {
  const { series: seriesParam } = await params;
  const [projects, project] = await Promise.all([
    getWorkProjects(),
    getWorkProject(seriesParam),
  ]);

  if (!project) notFound();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-transparent">
      <SrPageIntro
        heading={project.title}
        paragraphs={[
          `${project.title} — ${project.category.toLowerCase()} photography series by SKMNG, Tokyo-based visual storyteller.`,
        ]}
      />
      <JsonLd id="series-jsonld" data={projectPageGraph(project)} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={project.slug} />
      </Suspense>
    </main>
  );
}
