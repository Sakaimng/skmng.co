"use client";

import { useLayoutEffect, useRef } from "react";

import { ContactEmailCopy } from "@/components/ContactEmailCopy";
import { ContactTextLink } from "@/components/ContactTextLink";
import { InfoMark1121 } from "@/components/InfoMark1121";
import { useLocale } from "@/components/LocaleProvider";
import { profile } from "@/lib/site";

const DESKTOP_MQ = "(min-width: 768px)";
const WIDE_MQ = "(min-width: 1280px)";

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
  const bioRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  // Desktop: bio right edge → SKMNG end; rail left → first nav link;
  // rail top → 1121 mark top (clears language dropdown).
  useLayoutEffect(() => {
    const bio = bioRef.current;
    const rail = railRef.current;
    if (!bio || !rail) return;

    const clearBio = () => {
      bio.style.removeProperty("left");
      bio.style.removeProperty("width");
      bio.style.removeProperty("max-width");
    };
    const clearRail = () => {
      rail.style.removeProperty("left");
      rail.style.removeProperty("top");
      rail.style.removeProperty("width");
      rail.style.removeProperty("max-width");
    };

    const sync = () => {
      if (!window.matchMedia(DESKTOP_MQ).matches) {
        clearBio();
        clearRail();
        return;
      }

      const layout = rootRef.current;
      const mark = layout?.querySelector<HTMLElement>(".info-about__mark");
      const brand = document.querySelector<HTMLElement>(
        '.site-header-grid .nav-link[data-nav-href="/"]',
      );
      // First route link inside the mid nav (Project) — not the SKMNG brand.
      const firstNavLink = document.querySelector<HTMLElement>(
        '.site-header-grid nav .nav-link[data-nav-href]',
      );
      if (!layout || !brand) {
        clearBio();
        clearRail();
        return;
      }

      const gutterLeft = Math.round(
        parseFloat(getComputedStyle(layout).paddingLeft) || 0,
      );
      const gutterRight = readCssPx("--site-gutter-right", 24);
      const brandRight = Math.round(brand.getBoundingClientRect().right);
      const bioWidth = Math.max(0, brandRight - gutterLeft);

      if (window.matchMedia(WIDE_MQ).matches) {
        bio.style.left = `${gutterLeft}px`;
      } else {
        bio.style.removeProperty("left");
      }
      bio.style.width = `${bioWidth}px`;
      bio.style.maxWidth = `${bioWidth}px`;

      const railLeft = firstNavLink
        ? Math.round(firstNavLink.getBoundingClientRect().left)
        : Math.round(window.innerWidth * (2 / 3));
      // Keep meta/copyright clear of SOUND OFF + LIGHT/DARK on the right.
      const themeWrap = document.querySelector<HTMLElement>(".theme-toggle-wrap");
      let rightClearance = gutterRight;
      if (themeWrap && getComputedStyle(themeWrap).display !== "none") {
        const themeLeft = Math.round(themeWrap.getBoundingClientRect().left);
        rightClearance = Math.max(
          gutterRight,
          window.innerWidth - themeLeft + 16,
        );
      }
      const railWidth = Math.max(
        0,
        Math.min(
          24 * 16,
          Math.floor(window.innerWidth - railLeft - rightClearance),
        ),
      );
      rail.style.left = `${railLeft}px`;
      rail.style.width = `${railWidth}px`;
      rail.style.maxWidth = `${railWidth}px`;

      // Practice/contact stack starts with the numeral’s top edge.
      if (mark) {
        const layoutTop = layout.getBoundingClientRect().top;
        const markTop = mark.getBoundingClientRect().top;
        rail.style.top = `${Math.max(0, Math.round(markTop - layoutTop))}px`;
      } else {
        rail.style.removeProperty("top");
      }
    };

    sync();
    const frame = requestAnimationFrame(sync);
    const ro = new ResizeObserver(sync);
    ro.observe(bio);
    ro.observe(rail);
    const mark = rootRef.current?.querySelector(".info-about__mark");
    if (mark) ro.observe(mark);
    const header = document.querySelector(".site-header-grid");
    if (header) ro.observe(header);
    window.addEventListener("resize", sync);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", sync);
      clearBio();
      clearRail();
    };
  }, [locale]);

  return (
    <div className="info-about">
      <div ref={rootRef} className="info-about__layout">
        <div className="info-about__mark" aria-hidden>
          <InfoMark1121 className="info-about__mark-svg" />
        </div>

        {/* Mobile: scrolls as one stack above the numeral + dock.
            Desktop: columns position themselves; this wrapper is transparent. */}
        <div className="info-about__scroll">
          <div ref={bioRef} className="info-about__column info-about__column--bio">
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
          </div>

          <div ref={railRef} className="info-about__column info-about__column--rail">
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

            <div
              className="info-about__meta info-para-fade"
              style={{ animationDelay: "0.16s" }}
            >
              <p className="info-about__meta-line">{messages.info.location}</p>
              <p className="info-about__meta-line">{messages.info.siteCredit}</p>
              <p className="info-about__meta-line">{messages.info.copyright}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
