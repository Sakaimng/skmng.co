import { Suspense } from "react";

import { JsonLd } from "@/components/JsonLd";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { WorkExperience } from "@/components/WorkExperience";
import type { RouteLocale } from "@/lib/i18n/routing";
import { getSeoCopy } from "@/lib/i18n/seo";
import { projectIndexGraph } from "@/lib/seoSchema";
import { getOrderedProjects, workProjectPath } from "@/lib/works";
import { getWorkProjects } from "@/lib/works.server";

export async function ProjectIndexPage({ locale }: { locale: RouteLocale }) {
  const projects = await getWorkProjects();
  const ordered = getOrderedProjects(projects);
  const copy = getSeoCopy(locale);

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading={copy.projectTitle}
        paragraphs={[copy.projectSrParagraph]}
      />
      <nav className="sr-only" aria-label={copy.breadcrumbProject}>
        <ul>
          {ordered.map((project) => (
            <li key={project.slug}>
              <a href={workProjectPath(project.slug, locale)}>{project.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <JsonLd
        id="project-index-jsonld"
        data={projectIndexGraph(ordered, locale)}
      />
      <Suspense fallback={null}>
        <WorkExperience projects={projects} selectedSlug={null} />
      </Suspense>
    </main>
  );
}
