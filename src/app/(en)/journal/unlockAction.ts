"use server";

import { notFound, redirect } from "next/navigation";

import { grantJournalAccess, passwordMatches, safeJournalPath } from "@/lib/journalGate.server";
import { JOURNAL_PUBLIC } from "@/lib/nav";

export async function unlockJournalAction(
  _prev: { error: true; at: number } | null,
  formData: FormData,
) {
  if (!JOURNAL_PUBLIC) notFound();

  const password = String(formData.get("password") ?? "");
  if (!passwordMatches(password)) {
    return { error: true as const, at: Date.now() };
  }

  await grantJournalAccess();
  redirect(safeJournalPath(String(formData.get("next") ?? "/journal")));
}
