"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { useLocale } from "@/components/LocaleProvider";
import { usePageTransition } from "@/components/PageTransitionProvider";
import { useNavBand } from "@/hooks/useNavBand";
import {
  formatJournalDate,
  formatJournalTime,
  type JournalListItem,
} from "@/lib/journal";

const journalCellClass =
  "info-para-fade w-full border-0 bg-transparent p-0 text-left max-md:[&:nth-child(odd)]:pl-[var(--site-gutter-left)] max-md:[&:nth-child(even)]:pr-[var(--site-gutter-right)] max-md:[&:nth-child(even)]:text-right md:[&:nth-child(3n+1)]:pl-[var(--site-gutter-left)] md:[&:nth-child(3n)]:pr-[var(--site-gutter-right)] md:[&:nth-child(3n)]:text-right";

const journalGridClass =
  "journal-grid grid w-full grid-cols-2 gap-x-0 gap-y-[var(--site-stack-gap)] md:grid-cols-3 md:gap-y-2";

function rowsThatFit(available: number, cellH: number, rowGap: number) {
  if (cellH <= 0 || available <= 0) return 0;
  return Math.max(0, Math.floor((available + rowGap) / (cellH + rowGap)));
}

export function JournalIndex({ entries }: { entries: JournalListItem[] }) {
  const { navigate } = usePageTransition();
  const { locale } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const band = useNavBand(rootRef);
  const [aboveCount, setAboveCount] = useState(entries.length);

  const measureRows = useCallback(() => {
    const root = rootRef.current;
    if (!root || !band.ready) return;

    const grids = [...root.querySelectorAll<HTMLElement>(".journal-grid")];
    const grid = grids.find((node) => node.querySelector("button"));
    const cell = grid?.querySelector<HTMLElement>("button");
    if (!grid || !cell) return;

    const padTop = parseFloat(getComputedStyle(root).paddingTop) || 0;
    const rowGap = parseFloat(getComputedStyle(grid).rowGap) || 0;
    const cellH = cell.getBoundingClientRect().height;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
    const available = band.aboveBottom - padTop;
    const nextAbove = Math.min(entries.length, rowsThatFit(available, cellH, rowGap) * cols);
    setAboveCount((prev) => (prev === nextAbove ? prev : nextAbove));
  }, [band.aboveBottom, band.ready, entries.length]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const ro = new ResizeObserver(() => measureRows());
    if (root) ro.observe(root);
    window.addEventListener("resize", measureRows);
    const frame = requestAnimationFrame(() => measureRows());
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", measureRows);
    };
  }, [measureRows]);

  const above = entries.slice(0, aboveCount);
  const below = entries.slice(aboveCount);

  const renderEntry = (entry: JournalListItem, index: number) => {
    const dateLabel = formatJournalDate(entry.dateMs, locale);
    const timeLabel = formatJournalTime(entry.dateMs, locale);

    return (
      <button
        key={entry.slug}
        type="button"
        onClick={() => navigate(`/journal/${entry.slug}`)}
        aria-label={`${dateLabel} ${timeLabel}`}
        className={journalCellClass}
        style={{ animationDelay: `${index * 0.04 + 0.06}s` }}
      >
        <span
          className={`contact-link block leading-none text-foreground ${locale === "en" || locale === "fr" ? "uppercase" : ""}`}
        >
          {dateLabel}
        </span>
        <span className="mt-px block leading-none text-foreground">
          {timeLabel}
        </span>
      </button>
    );
  };

  return (
    <div ref={rootRef} className="altPadding site-band-page">
      <div className={journalGridClass}>{above.map(renderEntry)}</div>
      {below.length > 0 && band.ready ? (
        <div
          className="journal-index-below absolute inset-x-0 bottom-0 overflow-x-hidden overflow-y-auto overscroll-y-contain pb-[max(4.5rem,var(--site-chrome-bottom))]"
          style={{ top: band.belowTop }}
        >
          <div className={journalGridClass}>
            {below.map((entry, index) => renderEntry(entry, aboveCount + index))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
