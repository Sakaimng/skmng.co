import type { Metadata } from "next";
import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import { projectIndexGraph } from "@/lib/seoSchema";
import { defaultOgImagePath, defaultOgImageSize } from "@/lib/site";
import { getOrderedProjects, workProjectPath } from "@/lib/works";
import { getWorkProjects } from "@/lib/works.server";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Project",
  description:
    "Selected client and personal projects by SKMNG — visual storytelling, photography, and design.",
  alternates: { canonical: "/project" },
  openGraph: {
    title: "Project | SKMNG",
    description: "Selected client and personal projects by SKMNG.",
    url: "/project",
    images: [
      {
        url: defaultOgImagePath,
        width: defaultOgImageSize.width,
        height: defaultOgImageSize.height,
        alt: "SKMNG — project",
      },
    ],
  },
  twitter: {
    title: "Project | SKMNG",
    description: "Selected client and personal projects by SKMNG.",
    images: [defaultOgImagePath],
  },
};

export default async function ProjectPage() {
  const projects = await getWorkProjects();
  const ordered = getOrderedProjects(projects);

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading="Project"
        paragraphs={["Selected client and personal projects by SKMNG."]}
      />
      <nav className="sr-only" aria-label="Projects">
        <ul>
          {ordered.map((project) => (
            <li key={project.slug}>
              <a href={workProjectPath(project.slug)}>{project.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <JsonLd id="project-index-jsonld" data={projectIndexGraph(ordered)} />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={null} />
      </Suspense>
    </main>
  );
}
