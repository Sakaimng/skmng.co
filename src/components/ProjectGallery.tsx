"use client";

import { useEffect, useMemo, useRef } from "react";
import { getImageProps } from "next/image";

import { useLocale } from "@/components/LocaleProvider";
import { COVER_IMAGE_QUALITY } from "@/lib/imageQuality";
import { getProjectGalleryEntries } from "@/lib/projectGallery";
import {
  ProjectGalleryEngine,
  type ProjectGalleryItem,
} from "@/lib/projectGalleryEngine";
import type { WorkProject } from "@/lib/works";

/**
 * List-mode planes are ~24vw wide (landscape) and ~16vw (portrait); slider mode
 * doubles them to ~49vw / ~32vw, and the image is shown 1.25x zoomed inside.
 * 50vw covers the slider's largest plane at 1x and is within ~10% at 2x, without
 * requesting the full-viewport candidate for every plane in the default list view.
 */
const PLANE_IMAGE_SIZES = "(max-width: 768px) 100vw, 50vw";
const PLANE_IMAGE_WIDTH = 1920;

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
          quality: COVER_IMAGE_QUALITY,
        });
        return {
          slug: entry.slug,
          format: entry.format,
          src: typeof props.src === "string" ? props.src : entry.imageUrl,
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
          {columns.map((column) => (
            <ul
              key={column.side}
              className="project-gallery__column"
              data-side={column.side}
            >
              {column.rows.map((entry, index) => (
                <li key={entry.slug} className="project-gallery__row">
                  <button
                    type="button"
                    className="project-gallery__item"
                    data-pg-item
                    data-slug={entry.slug}
                  >
                    <span className="project-gallery__index">
                      {padIndex(column.offset + index + 1)}/
                    </span>
                    <span className="project-gallery__title">
                      {entry.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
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
