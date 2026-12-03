import type { Locale } from "@/lib/locale";

export type JournalListItem = {
  slug: string;
  dateMs: number;
  dateLabel: string;
  timeLabel: string;
  title: string;
};

export type JournalEntry = {
  slug: string;
  dateMs: number;
  dateLabel: string;
  timeLabel: string;
  title: string;
  paragraphs: string[];
  prev: { slug: string; dateLabel: string; timeLabel: string } | null;
  next: { slug: string; dateLabel: string; timeLabel: string } | null;
};

const DATE_LOCALES: Record<Locale, string> = {
  en: "en-GB",
  ja: "ja-JP",
  "zh-Hant": "zh-Hant-HK",
  ko: "ko-KR",
  fr: "fr-FR",
};

const DATE_FORMATTERS = Object.fromEntries(
  (Object.keys(DATE_LOCALES) as Locale[]).map((locale) => [
    locale,
    new Intl.DateTimeFormat(DATE_LOCALES[locale], {
      timeZone: "Asia/Tokyo",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  ]),
) as Record<Locale, Intl.DateTimeFormat>;

const TIME_FORMATTERS = Object.fromEntries(
  (Object.keys(DATE_LOCALES) as Locale[]).map((locale) => [
    locale,
    new Intl.DateTimeFormat(DATE_LOCALES[locale], {
      timeZone: "Asia/Tokyo",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  ]),
) as Record<Locale, Intl.DateTimeFormat>;

export function formatJournalDate(dateMs: number, locale: Locale = "en"): string {
  return DATE_FORMATTERS[locale].format(dateMs);
}

export function formatJournalTime(dateMs: number, locale: Locale = "en"): string {
  return TIME_FORMATTERS[locale].format(dateMs);
}
