import { Instrument_Sans, Noto_Sans_JP } from "next/font/google";

/**
 * Editorial pairing:
 * - Instrument Sans — refined Latin grotesque for chrome and English copy
 * - Noto Sans JP — quality Japanese face; preload off to protect LCP/CLS
 *
 * Both use `display: "swap"` and limited weights.
 */
export const fontLatin = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-latin",
  display: "swap",
  adjustFontFallback: true,
});

export const fontJapanese = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-japanese",
  display: "swap",
  preload: false,
  adjustFontFallback: true,
});

export const fontVariableClassName = `${fontLatin.variable} ${fontJapanese.variable}`;
