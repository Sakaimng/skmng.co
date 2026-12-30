"use client";

import { useEffect, useMemo, useState } from "react";

import { useLocale } from "@/components/LocaleProvider";
import {
  shopGalleryUrl,
  shopPrints,
  shopSizeFilters,
  type ShopPrint,
} from "@/data/shopCatalogue";

const DESKTOP_MQ = "(min-width: 768px)";

type Cols = 1 | 2 | 4;
type SortKey = "catalogue" | "new-in" | "price-asc" | "price-desc";

function formatMoney(amount: number) {
  return `$ ${amount}`;
}

function ShopProduct({
  print,
  soldOutLabel,
  newInLabel,
  eager = false,
}: {
  print: ShopPrint;
  soldOutLabel: string;
  newInLabel: string;
  eager?: boolean;
}) {
  return (
    <a
      className={`shop-product${print.soldOut ? " shop-product--sold-out" : ""}`}
      href={shopGalleryUrl}
      target="_blank"
      rel="noopener noreferrer"
    >
      <div className="shop-product__thumb">
        {print.newIn ? (
          <span className="shop-product__badge">{newInLabel}</span>
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- INPRNT CDN; next/image unoptimized + no remotePatterns */}
        <img
          className="shop-product__img"
          src={print.image.src}
          srcSet={`${print.image.src} 1x, ${print.image.src2x} 2x`}
          width={print.image.width}
          height={print.image.height}
          alt={print.fullName}
          decoding="async"
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "low"}
        />
      </div>
      <div className="shop-product__infos">
        <span className="shop-product__title">{print.title}</span>
        <span className="shop-product__price">
          {print.soldOut ? soldOutLabel : formatMoney(print.price)}
        </span>
        {print.sizes.length > 0 ? (
          <span className="shop-product__variants">
            {print.sizes.map((size) => (
              <span key={size}>{size}</span>
            ))}
          </span>
        ) : null}
      </div>
    </a>
  );
}

/**
 * Collection listing for `/shop`, matching a fashion new-arrivals grid:
 * title + count, column switch, inline filters, flush product cards.
 * Checkout continues on INPRNT.
 */
export function ShopExperience() {
  const { messages } = useLocale();
  const [desktop, setDesktop] = useState(false);
  const [cols, setCols] = useState<Cols>(4);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sizeFilter, setSizeFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("catalogue");

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ);
    const sync = () => {
      const isDesktop = mq.matches;
      setDesktop(isDesktop);
      setCols((current) => {
        if (isDesktop) return current === 1 ? 4 : current;
        return current === 4 ? 2 : current;
      });
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const visiblePrints = useMemo(() => {
    const filtered = shopPrints.filter((print) =>
      sizeFilter ? print.sizes.includes(sizeFilter) : true,
    );
    const next = [...filtered];
    if (sort === "price-asc") next.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") next.sort((a, b) => b.price - a.price);
    if (sort === "new-in") {
      next.sort((a, b) => Number(Boolean(b.newIn)) - Number(Boolean(a.newIn)));
    }
    return next;
  }, [sizeFilter, sort]);

  const filterCount = Number(Boolean(sizeFilter)) + Number(sort !== "catalogue");
  const activeCols = cols === 4 && !desktop ? 2 : cols;

  return (
    <div data-page-content className="shop-page">
      <div className="shop-collection-bar">
        <h1 className="shop-collection-bar__title">
          {messages.shop.heroTitle}
          <span className="shop-collection-bar__count">
            {visiblePrints.length}
          </span>
        </h1>

        <div
          className="shop-cols shop-cols--desktop"
          role="group"
          aria-label={messages.shop.columnSwitch}
        >
          <button
            type="button"
            className={`shop-cols__btn${cols === 4 ? " is-active" : ""}`}
            aria-pressed={cols === 4}
            onClick={() => setCols(4)}
          >
            4
          </button>
          <span className="shop-cols__sep" aria-hidden>
            \
          </span>
          <button
            type="button"
            className={`shop-cols__btn${cols === 2 ? " is-active" : ""}`}
            aria-pressed={cols === 2}
            onClick={() => setCols(2)}
          >
            2
          </button>
        </div>

        <div
          className="shop-cols shop-cols--mobile"
          role="group"
          aria-label={messages.shop.columnSwitch}
        >
          <button
            type="button"
            className={`shop-cols__btn${activeCols !== 1 ? " is-active" : ""}`}
            aria-pressed={activeCols !== 1}
            onClick={() => setCols(2)}
          >
            2
          </button>
          <span className="shop-cols__sep" aria-hidden>
            \
          </span>
          <button
            type="button"
            className={`shop-cols__btn${activeCols === 1 ? " is-active" : ""}`}
            aria-pressed={activeCols === 1}
            onClick={() => setCols(1)}
          >
            1
          </button>
        </div>

        <button
          type="button"
          className="shop-filter-trigger"
          aria-expanded={filtersOpen}
          aria-controls="shop-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {filtersOpen ? (
            messages.shop.closeFilters
          ) : (
            <>
              {messages.shop.filter}
              <span className="shop-filter-trigger__count">{filterCount}</span>
            </>
          )}
        </button>
      </div>

      <div
        id="shop-filters"
        className={`shop-filters${filtersOpen ? " is-open" : ""}`}
        hidden={!filtersOpen}
      >
        <div className="shop-filters__group">
          <p className="shop-filters__label">{messages.shop.filterSize}</p>
          <div className="shop-filters__options shop-filters__options--wrap">
            {shopSizeFilters.map((size) => {
              const active = sizeFilter === size;
              return (
                <button
                  key={size}
                  type="button"
                  className={`shop-filters__option${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() =>
                    setSizeFilter((current) => (current === size ? null : size))
                  }
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>

        <div className="shop-filters__group">
          <p className="shop-filters__label">{messages.shop.filterSort}</p>
          <div className="shop-filters__options">
            {(
              [
                ["catalogue", messages.shop.sortCatalogue],
                ["new-in", messages.shop.sortNewIn],
                ["price-asc", messages.shop.sortPriceAsc],
                ["price-desc", messages.shop.sortPriceDesc],
              ] as const
            ).map(([key, label]) => {
              const active = sort === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`shop-filters__option${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => setSort(key)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {filterCount > 0 ? (
          <button
            type="button"
            className="shop-filters__clear"
            onClick={() => {
              setSizeFilter(null);
              setSort("catalogue");
            }}
          >
            {messages.shop.clearFilters}
          </button>
        ) : null}
      </div>

      <section
        id="shop-collection"
        className="shop-grid"
        data-cols={activeCols}
        aria-label={messages.shop.featuredLabel}
      >
        {visiblePrints.map((print, index) => (
          <ShopProduct
            key={print.id}
            print={print}
            soldOutLabel={messages.shop.soldOut}
            newInLabel={messages.shop.newIn}
            eager={index < 4}
          />
        ))}
      </section>

      <p className="shop-credit">
        <a href={shopGalleryUrl} target="_blank" rel="noopener noreferrer">
          {messages.shop.galleryLink}
        </a>
      </p>
    </div>
  );
}
