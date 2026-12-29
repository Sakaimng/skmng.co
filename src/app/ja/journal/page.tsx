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
      title: "ジャーナル",
      description: "SKMNGのプライベートジャーナル。",
      robots: { index: false, follow: false },
      alternates: { canonical: "/ja/journal" },
      openGraph: {
        locale: "ja_JP",
        title: "ジャーナル | SKMNG",
        url: "/ja/journal",
        images: [{ url: defaultOgImagePath, alt: "SKMNG — ジャーナル" }],
      },
      twitter: {
        title: "ジャーナル | SKMNG",
      },
    }
  : {
      title: "ジャーナル",
      robots: { index: false, follow: false },
    };

export default async function JapaneseJournalPage() {
  if (!JOURNAL_PUBLIC) notFound();

  if (!(await isJournalUnlocked())) {
    return (
      <main className="overflow-x-hidden overflow-y-hidden bg-background">
        <SrPageIntro
          heading="ジャーナル"
          paragraphs={["SKMNGのプライベートジャーナル。"]}
        />
        <InfoExperience>
          <JournalPasswordForm nextPath="/ja/journal" />
        </InfoExperience>
      </main>
    );
  }

  const entries = await getJournalEntries();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <SrPageIntro
        heading="ジャーナル"
        paragraphs={["SKMNGのプライベートジャーナル。"]}
      />
      <InfoExperience>
        <JournalIndex entries={entries} />
      </InfoExperience>
    </main>
  );
}
