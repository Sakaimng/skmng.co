import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { InfoExperience } from "@/components/InfoExperience";
import { JournalIndex } from "@/components/JournalIndex";
import { JournalPasswordForm } from "@/components/JournalPasswordForm";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { isJournalUnlocked } from "@/lib/journalGate.server";
import { getJournalEntries } from "@/lib/journal.server";
import { JOURNAL_PUBLIC } from "@/lib/nav";
import { defaultOgImagePath } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = JOURNAL_PUBLIC
  ? {
      title: "Journal",
      description: "Private journal by SKMNG.",
      robots: { index: false, follow: false },
      alternates: { canonical: "/journal" },
      openGraph: {
        title: "Journal | SKMNG",
        url: "/journal",
        images: [{ url: defaultOgImagePath, alt: "SKMNG — journal" }],
      },
      twitter: {
        title: "Journal | SKMNG",
      },
    }
  : {
      title: "Journal",
      robots: { index: false, follow: false },
    };

export default async function JournalPage() {
  if (!JOURNAL_PUBLIC) notFound();

  if (!(await isJournalUnlocked())) {
    return (
      <main className="overflow-x-hidden overflow-y-hidden bg-background">
        <SrPageIntro
          heading="Journal"
          paragraphs={["Private journal by SKMNG."]}
        />
        <InfoExperience>
          <JournalPasswordForm nextPath="/journal" />
        </InfoExperience>
      </main>
    );
  }

  const entries = await getJournalEntries();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading="Journal"
        paragraphs={["Private journal by SKMNG."]}
      />
      <InfoExperience>
        <JournalIndex entries={entries} />
      </InfoExperience>
    </main>
  );
}
