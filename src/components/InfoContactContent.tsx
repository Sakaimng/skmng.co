"use client";

import { ContactEmailCopy } from "@/components/ContactEmailCopy";
import { ContactTextLink } from "@/components/ContactTextLink";
import { InfoMark1121 } from "@/components/InfoMark1121";
import { useLocale } from "@/components/LocaleProvider";
import { profile } from "@/lib/site";

export function InfoContactContent() {
  const { messages } = useLocale();

  return (
    <div className="info-about">
      <div className="info-about__layout">
        <div className="info-about__mark" aria-hidden>
          <InfoMark1121 className="info-about__mark-svg" />
        </div>

        <div className="info-about__column">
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

          <div className="info-about__aside info-para-fade" style={{ animationDelay: "0.12s" }}>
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
  );
}
