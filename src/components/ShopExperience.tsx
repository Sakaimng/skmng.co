"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { InprntShopEmbed } from "@/components/InprntShopEmbed";
import { useLocale } from "@/components/LocaleProvider";
import {
  shopCollectionHref,
  shopGalleryUrl,
  shopPrints,
  type ShopPrint,
} from "@/data/shopCatalogue";
import { useNavBand } from "@/hooks/useNavBand";
import { formatMessage } from "@/lib/i18n/messages";

gsap.registerPlugin(ScrollTrigger);

const DESKTOP_MQ = "(min-width: 768px)";

function padIndex(n: number) {
  return String(n).padStart(2, "0");
}

function ShopChapter({
  print,
  index,
  acquireLabel,
}: {
  print: ShopPrint;
  index: number;
  acquireLabel: string;
}) {
  const n = padIndex(index + 1);
  const isFull = print.layout === "full";
  const imageRight = print.layout === "image-right";

  return (
    <article
      id={`shop-print-${print.id}`}
      className={`shop-chapter shop-chapter--${print.layout}${imageRight ? " shop-chapter--flip" : ""}`}
      data-shop-chapter
      data-shop-layout={print.layout}
    >
      <div className="shop-chapter__media" data-shop-reveal="media">
        <div className="shop-chapter__frame">
          {/* eslint-disable-next-line @next/next/no-img-element -- INPRNT CDN; next/image unoptimized + no remotePatterns */}
          <img
            className="shop-chapter__img"
            src={print.image.src}
            srcSet={`${print.image.src} 1x, ${print.image.src2x} 2x`}
            width={print.image.width}
            height={print.image.height}
            alt={print.fullName}
            decoding="async"
            loading={index === 0 ? "eager" : "lazy"}
            fetchPriority={index === 0 ? "high" : "auto"}
          />
        </div>
      </div>

      <div className="shop-chapter__copy" data-shop-reveal="copy">
        <p className="shop-chapter__index" aria-hidden>
          {n}
        </p>
        <h2 className="shop-chapter__title">{print.title}</h2>
        <p className="shop-chapter__price">{print.priceLabel}</p>
        <a className="shop-chapter__cta" href={shopCollectionHref}>
          <span>{acquireLabel}</span>
          <span className="shop-chapter__cta-mark" aria-hidden>
            →
          </span>
        </a>
        {isFull ? (
          <p className="shop-chapter__aside" aria-hidden>
            {print.fullName}
          </p>
        ) : null}
      </div>
    </article>
  );
}

/**
 * Editorial exhibition for `/shop`: curated chapters from the live INPRNT
 * catalogue, then the interactive embed for size/finish and checkout.
 */
export function ShopExperience() {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const band = useNavBand(rootRef);
  const [desktop, setDesktop] = useState(false);
  const [stageDocked, setStageDocked] = useState(false);
  const [aboveMaxPx, setAboveMaxPx] = useState(0);
  const [activeId, setActiveId] = useState(shopPrints[0]?.id ?? "");
  const printCountLabel = formatMessage(messages.shop.printCount, {
    count: shopPrints.length,
  });

  useLayoutEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !desktop || !band.ready) {
      setStageDocked(false);
      setAboveMaxPx(0);
      return;
    }

    let raf = 0;
    const syncDock = () => {
      raf = 0;
      const top = stage.getBoundingClientRect().top;
      const docked = top > -48 && top < 72;
      setStageDocked(docked);
      if (!docked) {
        setAboveMaxPx(0);
        return;
      }
      const embed = stage.querySelector<HTMLElement>(".shop-page__embed");
      const embedTop = embed?.getBoundingClientRect().top ?? top;
      setAboveMaxPx(Math.max(0, band.aboveBottom - embedTop));
    };
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(syncDock);
    };

    syncDock();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [desktop, band.ready, band.aboveBottom]);

  const collectionSplit = desktop && band.ready && stageDocked && aboveMaxPx > 0;
  const navGapPx = collectionSplit
    ? Math.max(0, band.belowTop - band.aboveBottom)
    : 0;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const ctx = gsap.context(() => {
      const heroBits = root.querySelectorAll<HTMLElement>("[data-shop-hero]");
      const chapters = root.querySelectorAll<HTMLElement>("[data-shop-chapter]");

      if (reduceMotion) {
        gsap.set([heroBits, chapters], { clearProps: "all", autoAlpha: 1 });
        return;
      }

      gsap.set(heroBits, { autoAlpha: 0, y: 28 });
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .to(heroBits, {
          autoAlpha: 1,
          y: 0,
          duration: 0.9,
          stagger: 0.08,
        });

      chapters.forEach((chapter) => {
        const media = chapter.querySelector<HTMLElement>(
          '[data-shop-reveal="media"]',
        );
        const copy = chapter.querySelector<HTMLElement>(
          '[data-shop-reveal="copy"]',
        );
        const img = chapter.querySelector<HTMLElement>(".shop-chapter__img");

        if (media) {
          gsap.set(media, { clipPath: "inset(12% 8% 12% 8%)", autoAlpha: 0.35 });
        }
        if (img) gsap.set(img, { scale: 1.06 });
        if (copy) gsap.set(copy, { autoAlpha: 0, y: 36 });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: chapter,
            start: "top 78%",
            end: "top 28%",
            scrub: false,
            toggleActions: "play none none none",
            once: true,
          },
        });

        if (media) {
          tl.to(
            media,
            {
              clipPath: "inset(0% 0% 0% 0%)",
              autoAlpha: 1,
              duration: 1.05,
              ease: "power3.out",
            },
            0,
          );
        }
        if (img) {
          tl.to(
            img,
            { scale: 1, duration: 1.2, ease: "power2.out" },
            0,
          );
        }
        if (copy) {
          tl.to(
            copy,
            { autoAlpha: 1, y: 0, duration: 0.75, ease: "power3.out" },
            0.18,
          );
        }
      });
    }, root);

    return () => {
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const progressEl = progressRef.current;
    if (!root || !progressEl) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let raf = 0;
    const chapterEls = Array.from(
      root.querySelectorAll<HTMLElement>("[data-shop-chapter]"),
    );

    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      progressEl.style.setProperty("--shop-progress", String(p));
      progressEl.setAttribute("aria-valuenow", String(Math.round(p * 100)));

      let next = shopPrints[0]?.id ?? "";
      let best = Number.POSITIVE_INFINITY;
      for (const el of chapterEls) {
        const id = el.id.replace(/^shop-print-/, "");
        const rect = el.getBoundingClientRect();
        const dist = Math.abs(
          rect.top + rect.height * 0.35 - window.innerHeight * 0.4,
        );
        if (dist < best) {
          best = dist;
          next = id;
        }
      }
      setActiveId((prev) => (prev === next ? prev : next));
    };

    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    if (!reduceMotion) {
      ScrollTrigger.refresh();
    }

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-page-content
      className="shop-page"
      style={{ "--shop-progress": 0 } as CSSProperties}
    >
      <div
        ref={progressRef}
        className="shop-progress"
        role="progressbar"
        aria-label={messages.shop.scrollProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-hidden={false}
      >
        <span className="shop-progress__track" aria-hidden />
        <span className="shop-progress__fill" aria-hidden />
      </div>

      <header className="shop-hero">
        <p className="shop-hero__eyebrow" data-shop-hero>
          {messages.shop.editionLabel}
          <span className="shop-hero__count">{printCountLabel}</span>
        </p>
        <h1 className="shop-hero__title" data-shop-hero>
          {messages.shop.heroTitle}
        </h1>
        <p className="shop-hero__lead" data-shop-hero>
          {messages.shop.heroLead}
        </p>
        <div className="shop-hero__actions" data-shop-hero>
          <a className="shop-hero__cta" href={shopCollectionHref}>
            {messages.shop.enterCollection}
          </a>
          <a
            className="shop-hero__external"
            href={shopGalleryUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {messages.shop.galleryLink}
          </a>
        </div>
      </header>

      <nav className="shop-index" aria-label={messages.shop.indexLabel}>
        <p className="shop-index__label">{messages.shop.indexLabel}</p>
        <ol className="shop-index__list">
          {shopPrints.map((print, i) => {
            const active = print.id === activeId;
            return (
              <li key={print.id}>
                <a
                  className={`shop-index__link${active ? " is-active" : ""}`}
                  href={`#shop-print-${print.id}`}
                  aria-current={active ? "true" : undefined}
                >
                  <span className="shop-index__n">{padIndex(i + 1)}</span>
                  <span className="shop-index__name">{print.title}</span>
                  <span className="shop-index__price">{print.priceLabel}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>

      <section
        className="shop-featured"
        aria-label={messages.shop.featuredLabel}
      >
        {shopPrints.map((print, i) => (
          <ShopChapter
            key={print.id}
            print={print}
            index={i}
            acquireLabel={messages.shop.acquire}
          />
        ))}
      </section>

      <section
        className={`shop-collection${desktop ? " shop-collection--stage" : ""}`}
        aria-label={messages.a11y.shopEmbed}
        style={
          collectionSplit
            ? ({
                "--shop-above-max": `${aboveMaxPx}px`,
                "--shop-nav-gap": `${navGapPx}px`,
              } as CSSProperties)
            : undefined
        }
      >
        <div
          id="shop-collection"
          ref={stageRef}
          className="shop-collection__stage"
        >
          <header className="shop-collection__head">
            <p className="shop-collection__eyebrow">
              {messages.shop.editionLabel}
            </p>
            <h2 className="shop-collection__title">
              {messages.shop.collectionTitle}
            </h2>
            <p className="shop-collection__lead">
              {messages.shop.collectionLead}
            </p>
          </header>
          <div className="shop-page__embed">
            <InprntShopEmbed navGapPx={navGapPx} />
          </div>
          <p className="shop-collection__credit">{messages.shop.credit}</p>
          <p className="shop-collection__fallback">
            <a
              href={shopGalleryUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {messages.a11y.openInprntShop}
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
