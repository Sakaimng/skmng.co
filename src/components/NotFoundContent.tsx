"use client";

import Link from "next/link";

import { useLocale } from "@/components/LocaleProvider";
import { localizeHref } from "@/lib/localePath";

export function NotFoundContent() {
  const { locale, messages } = useLocale();

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <h1>{messages.notFound.title}</h1>
      <p className="m-0 opacity-70">{messages.notFound.body}</p>
      <Link href={localizeHref("/", locale)}>{messages.mobileNav.home}</Link>
    </div>
  );
}
