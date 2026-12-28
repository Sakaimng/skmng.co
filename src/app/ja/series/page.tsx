import type { Metadata } from "next";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import { japaneseAlternates } from "@/lib/seoAlternates";
import { projectIndexGraph } from "@/lib/seoSchema";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getOrderedProjects, workProjectPath } from "@/lib/works";
import { getWorkProjects } from "@/lib/works.server";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "シリーズ",
  description:
    "SKMNGによるクライアントワークと個人シリーズ。ビジュアルストーリーテリング、写真、デザイン。",
  alternates: japaneseAlternates("/series"),
  openGraph: {
    locale: "ja_JP",
    title: "シリーズ | SKMNG",
    description: "SKMNGによるクライアントワークと個人シリーズ。",
    url: "/ja/series",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — シリーズ",
      },
    ],
  },
  twitter: {
    title: "シリーズ | SKMNG",
    description: "SKMNGによるクライアントワークと個人シリーズ。",
    images: [defaultOgImagePath],
  },
};

export default async function JapaneseSeriesPage() {
  const projects = await getWorkProjects();
  const ordered = getOrderedProjects(projects);

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading="シリーズ"
        paragraphs={["SKMNGによるクライアントワークと個人シリーズ。"]}
      />
      <nav className="sr-only" aria-label="シリーズ">
        <ul>
          {ordered.map((project) => (
            <li key={project.slug}>
              <a href={`/ja${workProjectPath(project.slug)}`}>{project.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <JsonLd id="series-index-jsonld-ja" data={projectIndexGraph(ordered, "ja")} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={null} />
      </Suspense>
    </main>
  );
}
