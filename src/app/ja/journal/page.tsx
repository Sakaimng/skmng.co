import type { Metadata } from "next";

import { InfoExperience } from "@/components/InfoExperience";
import { JournalIndex } from "@/components/JournalIndex";
import { JournalPasswordForm } from "@/components/JournalPasswordForm";
import { SrPageIntro } from "@/components/SrOnlySeo";
import { isJournalUnlocked } from "@/lib/journalGate.server";
import { getJournalEntries } from "@/lib/journal.server";
import { defaultOgImagePath } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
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
};

export default async function JapaneseJournalPage() {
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
