import type { Metadata } from "next";

import { NotFoundContent } from "@/components/NotFoundContent";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page is not part of SKMNG.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-[var(--site-gutter)]">
      <NotFoundContent />
    </main>
  );
}
