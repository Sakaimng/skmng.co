"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { getImageProps } from "next/image";

import { useLocale } from "@/components/LocaleProvider";
import { GRID_IMAGE_QUALITY } from "@/lib/imageQuality";
import { getAssetDerivativeUrl } from "@/lib/assetUrls";
import { getProjectGalleryEntries } from "@/lib/projectGallery";
import {
  ProjectGalleryEngine,
  type ProjectGalleryItem,
} from "@/lib/projectGalleryEngine";
import type { WorkProject } from "@/lib/works";

/** Extra air above/below the mid-page nav inside the list spacer. */
const NAV_CLEAR_PAD_PX = 22;

/**
 * List-mode planes are ~24vw wide (landscape) and ~16vw (portrait); slider mode
 * doubles them to ~49vw / ~32vw, and the image is shown 1.25x zoomed inside.
 * Sources are pre-baked `mid` (~1440) derivatives — with unoptimized next/image,
 * requesting a 1920 layout width only inflated decode cost.
 */
const PLANE_IMAGE_SIZES = "(max-width: 768px) 100vw, 50vw";
const PLANE_IMAGE_WIDTH = 1440;

type ProjectGalleryProps = {
  projects: WorkProject[];
  onSelect: (slug: string) => void;
  enabled?: boolean;
};

function padIndex(value: number) {
  return String(value).padStart(2, "0");
}

/**
 * Project directory: a static two-column index either side of an endlessly
 * looping image strip. Scrolling settles on a project; clicking the centred
 * image (or pressing Enter) opens it. "Slider" turns the strip on its side.
 */
export function ProjectGallery({
  projects,
  onSelect,
  enabled = true,
}: ProjectGalleryProps) {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ProjectGalleryEngine | null>(null);
  const onSelectRef = useRef(onSelect);
  const enabledRef = useRef(enabled);

  const entries = useMemo(() => getProjectGalleryEntries(projects), [projects]);

  const items = useMemo<ProjectGalleryItem[]>(
    () =>
      entries.map((entry) => {
        const { props } = getImageProps({
          alt: "",
          src: entry.imageUrl,
          width: PLANE_IMAGE_WIDTH,
          height: Math.round(
            (PLANE_IMAGE_WIDTH * entry.imageHeight) / entry.imageWidth,
          ),
          sizes: PLANE_IMAGE_SIZES,
          quality: GRID_IMAGE_QUALITY,
        });
        return {
          slug: entry.slug,
          format: entry.format,
          src: typeof props.src === "string" ? props.src : entry.imageUrl,
          fallbackSrc: getAssetDerivativeUrl(entry.imageUrl, "mid"),
          srcSet: props.srcSet,
          sizes: props.sizes,
          width: entry.imageWidth,
          height: entry.imageHeight,
        };
      }),
    [entries],
  );

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !items.length) return;

    const engine = new ProjectGalleryEngine({
      root,
      items,
      onOpen: (slug) => onSelectRef.current(slug),
    });
    engine.setEnabled(enabledRef.current);
    engineRef.current = engine;

    return () => {
      engineRef.current = null;
      engine.destroy();
    };
  }, [items]);

  useEffect(() => {
    enabledRef.current = enabled;
    engineRef.current?.setEnabled(enabled);
  }, [enabled]);

  // Keep a vertical hole in both title columns so mid-page nav (and SKMNG) stay clear.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const sync = () => {
      const nav = document.querySelector<HTMLElement>(".site-header-grid nav");
      const brand = document.querySelector<HTMLElement>(
        '.site-header-grid .nav-link[data-nav-href="/"]',
      );
      let clearH = 48;
      for (const el of [nav, brand]) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.height <= 0) continue;
        clearH = Math.max(clearH, Math.ceil(r.height) + NAV_CLEAR_PAD_PX * 2);
      }
      root.style.setProperty("--pg-nav-clear-min", `${clearH}px`);
    };

    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(document.documentElement);
    const header = document.querySelector(".site-header-grid");
    if (header) ro.observe(header);
    window.addEventListener("resize", sync, { passive: true });

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
      root.style.removeProperty("--pg-nav-clear-min");
    };
  }, []);

  const splitAt = Math.ceil(entries.length / 2);
  const columns = [
    { side: "start", rows: entries.slice(0, splitAt), offset: 0 },
    { side: "end", rows: entries.slice(splitAt), offset: splitAt },
  ] as const;

  return (
    <div ref={rootRef} className="project-gallery" data-layout="list">
      <div className="project-gallery__stage" data-pg-stage aria-hidden />

      <div className="project-gallery__loader" data-pg-loader aria-hidden>
        <span className="project-gallery__loader-bar" data-pg-loader-bar />
      </div>

      <div className="project-gallery__toggle">
        <button
          type="button"
          className="project-gallery__toggle-button"
          data-pg-toggle="list"
          aria-pressed="true"
        >
          {messages.work.list}
        </button>
        <button
          type="button"
          className="project-gallery__toggle-button"
          data-pg-toggle="slider"
          aria-pressed="false"
        >
          {messages.work.slider}
        </button>
      </div>

      <nav
        className="project-gallery__list"
        data-pg-list
        aria-label={messages.a11y.projects}
      >
        <div className="project-gallery__columns">
          {columns.map((column) => {
            const aboveCount = Math.floor(column.rows.length / 2);
            const above = column.rows.slice(0, aboveCount);
            const below = column.rows.slice(aboveCount);

            const renderRow = (
              entry: (typeof column.rows)[number],
              indexInColumn: number,
            ) => (
              <li key={entry.slug} className="project-gallery__row">
                <button
                  type="button"
                  className="project-gallery__item"
                  data-pg-item
                  data-slug={entry.slug}
                >
                  <span className="project-gallery__index">
                    {padIndex(column.offset + indexInColumn + 1)}/
                  </span>
                  <span className="project-gallery__title">{entry.title}</span>
                </button>
              </li>
            );

            return (
              <ul
                key={column.side}
                className="project-gallery__column"
                data-side={column.side}
              >
                {above.map((entry, index) => renderRow(entry, index))}
                <li className="project-gallery__nav-clear" aria-hidden />
                {below.map((entry, index) =>
                  renderRow(entry, aboveCount + index),
                )}
              </ul>
            );
          })}
        </div>
      </nav>

      <div className="project-gallery__crosshair" data-pg-crosshair aria-hidden>
        <span
          className="project-gallery__crosshair-box"
          data-pg-crosshair-box
        />
        <span
          className="project-gallery__crosshair-fill"
          data-pg-crosshair-fill
        />
        <p className="project-gallery__crosshair-label">
          <span data-pg-crosshair-text>{messages.work.openProject}</span>
        </p>
      </div>
    </div>
  );
}
