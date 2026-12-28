import type { Metadata } from "next";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import { projectIndexGraph } from "@/lib/seoSchema";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getOrderedProjects, workProjectPath } from "@/lib/works";
import { getWorkProjects } from "@/lib/works.server";
import { bilingualAlternates } from "@/lib/seoAlternates";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Series",
  description:
    "Selected client and personal series by SKMNG — visual storytelling, photography, and design.",
  alternates: bilingualAlternates("/series"),
  openGraph: {
    title: "Series | SKMNG",
    description: "Selected client and personal series by SKMNG.",
    url: "/series",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — series",
      },
    ],
  },
  twitter: {
    title: "Series | SKMNG",
    description: "Selected client and personal series by SKMNG.",
    images: [defaultOgImagePath],
  },
};

export default async function SeriesPage() {
  const projects = await getWorkProjects();
  const ordered = getOrderedProjects(projects);

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading="Series"
        paragraphs={["Selected client and personal series by SKMNG."]}
      />
      <nav className="sr-only" aria-label="Series">
        <ul>
          {ordered.map((project) => (
            <li key={project.slug}>
              <a href={workProjectPath(project.slug)}>{project.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <JsonLd id="series-index-jsonld" data={projectIndexGraph(ordered)} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={null} />
      </Suspense>
    </main>
  );
}
