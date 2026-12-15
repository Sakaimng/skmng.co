"use client";

import { InprntShopEmbed } from "@/components/InprntShopEmbed";
import { useLocale } from "@/components/LocaleProvider";
import { inprntShop } from "@/lib/inprnt";

export function ShopExperience() {
  const { messages, locale } = useLocale();
  const upper = locale === "en" || locale === "fr";

  return (
    <div data-page-content className="shop-page">
      <header className="shop-page__intro info-para-fade">
        <h1
          className={`shop-page__title ${upper ? "uppercase" : ""}`}
        >
          {messages.shop.pageTitle}
        </h1>
        <p className="shop-page__lead">{messages.shop.intro}</p>
      </header>

      <section
        className="shop-page__embed info-para-fade"
        style={{ animationDelay: "0.08s" }}
        aria-label={messages.a11y.shopEmbed}
      >
        <InprntShopEmbed />
      </section>

      <footer
        className="shop-page__footer info-para-fade"
        style={{ animationDelay: "0.14s" }}
      >
        <p className="shop-page__credit">{messages.shop.credit}</p>
        <p className="shop-page__gallery">
          <a
            href={inprntShop.galleryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="contact-link"
            aria-label={messages.a11y.openInprntShop}
          >
            <span>{messages.shop.galleryLink}</span>
          </a>
        </p>
      </footer>
    </div>
  );
}
