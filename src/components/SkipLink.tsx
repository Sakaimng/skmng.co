"use client";

import { useLocale } from "@/components/LocaleProvider";

export function SkipLink() {
  const { messages } = useLocale();
  return (
    <a className="skip-link" href="#page-content">
      {messages.a11y.skipToContent}
    </a>
  );
}
