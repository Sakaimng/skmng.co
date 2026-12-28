import type { Metadata } from "next";

import { NotFoundContent } from "@/components/NotFoundContent";

export const metadata: Metadata = {
  title: "ページが見つかりません",
  description: "このページはSKMNGの一部ではありません。",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-[var(--site-gutter)]">
      <NotFoundContent />
    </main>
  );
}
