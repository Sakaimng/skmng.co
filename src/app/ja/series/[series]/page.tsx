import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import { japaneseAlternates } from "@/lib/seoAlternates";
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
    return { title: "シリーズ" };
  }

  const canonical = `/series/${encodeURIComponent(project.slug)}`;
  const description = `${project.title} — SKMNGによる写真シリーズ。東京を拠点とするビジュアルストーリーテラー。`;

  return {
    title: project.title,
    description,
    alternates: japaneseAlternates(canonical),
    openGraph: {
      locale: "ja_JP",
      title: `${project.title} | SKMNG`,
      description,
      url: `/ja${canonical}`,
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

export default async function JapaneseSeriesDetailPage({
  params,
}: SeriesPageProps) {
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
          `${project.title} — SKMNGによる写真シリーズ。東京を拠点とするビジュアルストーリーテラー。`,
        ]}
      />
      <JsonLd id="series-jsonld-ja" data={projectPageGraph(project, "ja")} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={project.slug} />
      </Suspense>
    </main>
  );
}
