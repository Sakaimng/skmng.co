"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { ContactEmailCopy } from "@/components/ContactEmailCopy";
import { ContactTextLink } from "@/components/ContactTextLink";
import { InfoMark1121 } from "@/components/InfoMark1121";
import { useLocale } from "@/components/LocaleProvider";
import { useNavBand } from "@/hooks/useNavBand";
import { profile } from "@/lib/site";

const DESKTOP_MQ = "(min-width: 768px)";
const WIDE_MQ = "(min-width: 1280px)";
const NAV_CLEARANCE_PX = 32;

function readCssPx(varName: string, fallback: number) {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function InfoContactContent() {
  const { messages, locale } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const band = useNavBand(rootRef);
  const [midSplit, setMidSplit] = useState<{
    aboveMax: number;
    belowTop: number;
  } | null>(null);

  // Wide desktop: push the right-rail column past the live nav cluster.
  useLayoutEffect(() => {
    const column = columnRef.current;
    if (!column) return;

    const clear = () => {
      column.style.removeProperty("left");
      column.style.removeProperty("width");
    };

    const sync = () => {
      if (!window.matchMedia(WIDE_MQ).matches) {
        clear();
        return;
      }
      const nav = document.querySelector<HTMLElement>(".site-header-grid nav");
      if (!nav) {
        clear();
        return;
      }
      const left = Math.ceil(
        nav.getBoundingClientRect().right + NAV_CLEARANCE_PX,
      );
      const gutterRight = readCssPx("--site-gutter-right", 24);
      const available = Math.max(
        0,
        Math.floor(window.innerWidth - left - gutterRight),
      );
      column.style.left = `${left}px`;
      column.style.width = `${Math.min(24 * 16, available)}px`;
    };

    sync();
    const frame = requestAnimationFrame(sync);
    const ro = new ResizeObserver(sync);
    ro.observe(column);
    const header = document.querySelector(".site-header-grid");
    if (header) ro.observe(header);
    window.addEventListener("resize", sync);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", sync);
      clear();
    };
  }, [locale]);

  // Mid desktop: park copy above the nav band; socials + meta below it.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !band.ready) return;

    const sync = () => {
      const mid =
        window.matchMedia(DESKTOP_MQ).matches &&
        !window.matchMedia(WIDE_MQ).matches;
      if (!mid) {
        setMidSplit(null);
        return;
      }
      const padTop = parseFloat(getComputedStyle(root).paddingTop) || 0;
      const aboveMax = Math.max(0, band.aboveBottom - padTop);
      setMidSplit(
        aboveMax > 0 ? { aboveMax, belowTop: band.belowTop } : null,
      );
    };

    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [band.aboveBottom, band.belowTop, band.ready]);

  const aboveStyle: CSSProperties | undefined = midSplit
    ? { maxHeight: midSplit.aboveMax, paddingBottom: 0, overflow: "hidden" }
    : undefined;

  const belowStyle: CSSProperties | undefined = midSplit
    ? {
        position: "absolute",
        top: midSplit.belowTop,
        left: "var(--site-gutter-left)",
        width: "min(22rem, calc(33.333vw - var(--site-gutter-left) - 5rem))",
      }
    : undefined;

  const aside = (
    <div
      className="info-about__aside info-para-fade"
      style={{ animationDelay: "0.12s" }}
    >
      <section
        className="info-about__block"
        aria-labelledby="info-contact-heading"
      >
        <h2 id="info-contact-heading" className="info-about__label">
          {messages.info.contactInquiries}
        </h2>
        <div className="info-about__list">
          <ContactEmailCopy email={profile.email} />
        </div>
      </section>

      <section
        className="info-about__block"
        aria-labelledby="info-book-heading"
      >
        <h2 id="info-book-heading" className="info-about__label">
          {messages.info.linkBook}
        </h2>
        <ul className="info-about__list">
          <li>
            <ContactTextLink
              href={profile.book}
              label={messages.a11y.openBook}
            >
              {messages.info.bookTitle}
            </ContactTextLink>
          </li>
        </ul>
      </section>

      <section
        className="info-about__block"
        aria-labelledby="info-socials-heading"
      >
        <h2 id="info-socials-heading" className="info-about__label">
          {messages.info.socialsLabel}
        </h2>
        <ul className="info-about__list">
          <li>
            <ContactTextLink
              href={profile.threads}
              label={messages.a11y.openThreads}
            >
              {messages.info.linkThreads}
            </ContactTextLink>
          </li>
        </ul>
      </section>
    </div>
  );

  const meta = (
    <div
      className="info-about__meta info-para-fade"
      style={{ animationDelay: "0.16s" }}
    >
      <p className="info-about__meta-line">{messages.info.location}</p>
      <p className="info-about__meta-line">{messages.info.siteCredit}</p>
      <p className="info-about__meta-line">{messages.info.copyright}</p>
    </div>
  );

  return (
    <div className="info-about">
      <div ref={rootRef} className="info-about__layout">
        <div className="info-about__mark" aria-hidden>
          <InfoMark1121 className="info-about__mark-svg" />
        </div>

        <div ref={columnRef} className="info-about__column" style={aboveStyle}>
          <h1 className="info-about__title">{messages.info.pageTitle}</h1>

          <section
            className="info-about__block info-about__block--bio info-para-fade"
            aria-labelledby="info-bio-heading"
          >
            <h2 id="info-bio-heading" className="info-about__label">
              {messages.info.biographyLabel}
            </h2>
            <div className="info-about__body">
              {messages.info.bio.map((paragraph, index) => (
                <p key={index} className="info-about__para">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>

          <section
            className="info-about__block info-about__block--practice info-para-fade"
            style={{ animationDelay: "0.08s" }}
            aria-labelledby="info-practice-heading"
          >
            <h2 id="info-practice-heading" className="info-about__label">
              {messages.info.practiceLabel}
            </h2>
            <p className="info-about__para">{messages.info.role}</p>
          </section>

          {midSplit ? null : (
            <>
              {aside}
              {meta}
            </>
          )}
        </div>

        {midSplit ? (
          <div
            className="info-about__column info-about__column--below"
            style={belowStyle}
          >
            {aside}
            {meta}
          </div>
        ) : null}
      </div>
    </div>
  );
}
