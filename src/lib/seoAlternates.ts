import type { Metadata } from "next";

/** hreflang pair for an unprefixed English path and its `/ja` twin. */
export function bilingualAlternates(canonicalEn: string): Metadata["alternates"] {
  const en = canonicalEn === "" ? "/" : canonicalEn;
  const ja = en === "/" ? "/ja" : `/ja${en}`;
  return {
    canonical: en,
    languages: {
      en,
      ja,
      "x-default": en,
    },
  };
}

export function japaneseAlternates(canonicalEn: string): Metadata["alternates"] {
  const en = canonicalEn === "" ? "/" : canonicalEn;
  const ja = en === "/" ? "/ja" : `/ja${en}`;
  return {
    canonical: ja,
    languages: {
      en,
      ja,
      "x-default": en,
    },
  };
}
