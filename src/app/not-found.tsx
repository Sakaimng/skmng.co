import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page is not part of SKMNG.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-[var(--site-gutter)]">
      <div className="flex flex-col items-center gap-4 text-center">
        <h1>Page not found</h1>
        <p className="m-0 opacity-70">This page is not part of SKMNG.</p>
        <Link href="/">Home</Link>
      </div>
    </main>
  );
}
