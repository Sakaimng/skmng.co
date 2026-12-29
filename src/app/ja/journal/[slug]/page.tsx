import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { InfoExperience } from "@/components/InfoExperience";
import { JournalArticle } from "@/components/JournalArticle";
import { JournalPasswordForm } from "@/components/JournalPasswordForm";
import { isJournalUnlocked } from "@/lib/journalGate.server";
import { getJournalEntries, getJournalEntry } from "@/lib/journal.server";
import { JOURNAL_PUBLIC } from "@/lib/nav";
import { defaultOgImagePath } from "@/lib/site";

export const dynamic = "force-dynamic";

type JournalEntryPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const entries = await getJournalEntries();
  return entries.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: JournalEntryPageProps): Promise<Metadata> {
  if (!JOURNAL_PUBLIC) {
    return { title: "ジャーナル", robots: { index: false, follow: false } };
  }

  if (!(await isJournalUnlocked())) {
    return {
      title: "ジャーナル",
      robots: { index: false, follow: false },
    };
  }

  const { slug } = await params;
  const entry = await getJournalEntry(slug);

  if (!entry) {
    return { title: "ジャーナル", robots: { index: false, follow: false } };
  }

  const canonical = `/ja/journal/${entry.slug}`;

  return {
    title: entry.title,
    description: entry.paragraphs[0] ?? entry.title,
    alternates: { canonical },
    openGraph: {
      locale: "ja_JP",
      title: `${entry.dateLabel} | SKMNG`,
      description: entry.paragraphs[0] ?? entry.title,
      url: canonical,
      images: [{ url: defaultOgImagePath, alt: "SKMNG — ジャーナル" }],
    },
    twitter: {
      title: `${entry.dateLabel} | SKMNG`,
      description: entry.paragraphs[0] ?? entry.title,
    },
    robots: { index: false, follow: false },
  };
}

export default async function JapaneseJournalEntryPage({
  params,
}: JournalEntryPageProps) {
  if (!JOURNAL_PUBLIC) notFound();

  const { slug } = await params;

  if (!(await isJournalUnlocked())) {
    return (
      <main className="overflow-x-hidden overflow-y-hidden bg-background">
        <InfoExperience>
          <JournalPasswordForm nextPath={`/ja/journal/${slug}`} />
        </InfoExperience>
      </main>
    );
  }

  const entry = await getJournalEntry(slug);

  if (!entry) notFound();

  return (
    <main className="overflow-x-hidden overflow-y-hidden bg-background">
      <InfoExperience>
        <JournalArticle entry={entry} />
      </InfoExperience>
    </main>
  );
}
