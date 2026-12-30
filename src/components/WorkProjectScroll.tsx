"use client";

import Image from "next/image";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { gsap } from "gsap";

import { useLocale } from "@/components/LocaleProvider";
import { ProjectStoryLightbox } from "@/components/ProjectStoryLightbox";
import { formatMessage } from "@/lib/i18n/messages";
import { TickProgress } from "@/components/TickProgress";

import { getAssetDerivativeUrl } from "@/lib/assetUrls";
import {
  GRID_IMAGE_QUALITY,
  PROJECT_THUMB_SIZES,
} from "@/lib/imageQuality";
import type { AssetImage } from "@/lib/assets";
import { clearWorkEntryCover } from "@/lib/workNavEvents";
import type { WorkProject } from "@/lib/works";
import { getOrderedProjects } from "@/lib/works";

const WHEEL_TRAVEL = 1750;
const TOUCH_TRAVEL = 620;
const EDGE_PX = 25;
const NAV_ARM_MS = 2250;
const MOBILE_MQ = "(max-width: 767px)";

type WorkProjectScrollProps = {
  project: WorkProject;
  projects: WorkProject[];
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
  onAdvanceToNext: (
    fromSlug: string,
    toSlug: string,
    commit: () => void,
  ) => void;
  onInitialHeroReady?: () => void;
  deferHeroReady?: boolean;
};

type WideBlock = { type: "wide"; image: AssetImage; mediaIndex: number };
type PortraitBlock = {
  type: "portrait";
  image: AssetImage;
  mediaIndex: number;
};
type PairBlock = {
  type: "pair";
  left: AssetImage;
  right: AssetImage;
  mediaIndex: number;
  alignEnd: boolean;
};
type MediaBlock = WideBlock | PortraitBlock | PairBlock;

function isPortrait(image: AssetImage) {
  return (
    image.width != null &&
    image.height != null &&
    image.height > image.width
  );
}

/** Full-width frames, with neighbouring portraits paired side by side. */
function buildBlocks(images: AssetImage[]): MediaBlock[] {
  const blocks: MediaBlock[] = [];
  let alignEnd = true;
  for (let index = 0; index < images.length; index += 1) {
    const image = images[index];
    const next = images[index + 1];
    if (image && next && isPortrait(image) && isPortrait(next)) {
      blocks.push({
        type: "pair",
        left: image,
        right: next,
        mediaIndex: index,
        alignEnd,
      });
      alignEnd = !alignEnd;
      index += 1;
      continue;
    }
    if (image && isPortrait(image)) {
      blocks.push({ type: "portrait", image, mediaIndex: index });
      continue;
    }
    if (image) blocks.push({ type: "wide", image, mediaIndex: index });
  }
  return blocks;
}

function scrollDuration(distance: number, scrollSpan: number) {
  const span = Math.max(scrollSpan, 1);
  const scaled = 0.8 + 2 * Math.sqrt(Math.min(1, Math.abs(distance) / span));
  const factor = span < 3000 ? 0.8 : span > 10000 ? 1.2 : 1;
  return Math.max(1, Math.min(2.75, scaled * factor));
}

/** Frames this early in a project sit inside the first mobile viewport, so they must not wait on lazy-loading. */
const EARLY_FRAME_COUNT = 2;

function ProjectPhoto({
  image,
  eager = false,
  early = false,
  className,
  alt,
  sizes,
  quality = GRID_IMAGE_QUALITY,
  /** `mid` for case frames, `grid` for rail thumbs. Lightbox keeps full masters. */
  derivative = "mid",
}: {
  image: AssetImage;
  /** Above-the-fold frame. Eager + preload so it is decoded before the cover lifts. */
  eager?: boolean;
  /** Loads without lazy-loading but is not preloaded. */
  early?: boolean;
  className: string;
  alt: string;
  sizes: string;
  quality?: number;
  derivative?: "grid" | "mid";
}) {
  const webp = getAssetDerivativeUrl(image.id, derivative, "webp");
  const jpeg = getAssetDerivativeUrl(image.id, derivative);
  return (
    <Image
      src={webp}
      alt={alt}
      width={image.width ?? 1920}
      height={image.height ?? 1080}
      quality={quality}
      sizes={sizes}
      preload={eager}
      loading={eager || early ? "eager" : "lazy"}
      draggable={false}
      className={className}
      onError={(event) => {
        const img = event.currentTarget;
        if (img.dataset.fallback === "1") return;
        img.dataset.fallback = "1";
        img.src = jpeg;
      }}
    />
  );
}

export const WorkProjectScroll = memo(function WorkProjectScroll({
  project,
  projects,
  scrollRootRef,
  onAdvanceToNext,
  onInitialHeroReady,
  deferHeroReady = false,
}: WorkProjectScrollProps) {
  const { messages } = useLocale();
  const photographAlt = formatMessage(messages.a11y.photograph, {
    title: project.title,
  });
  const caseRootRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const railInnerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);
  const nextCueRef = useRef<HTMLDivElement>(null);
  const prevCueRef = useRef<HTMLDivElement>(null);
  const nextLabelRef = useRef<HTMLParagraphElement>(null);
  const prevLabelRef = useRef<HTMLParagraphElement>(null);
  const nextVeilRef = useRef<HTMLDivElement>(null);
  const prevVeilRef = useRef<HTMLDivElement>(null);
  const heroReadyRef = useRef(false);
  const introStartedRef = useRef(false);
  const navArmedRef = useRef(false);
  const navigatingRef = useRef(false);
  const nextTravelRef = useRef(0);
  const prevTravelRef = useRef(0);
  const nextShownRef = useRef(false);
  const prevShownRef = useRef(false);

  const progressLabelRef = useRef<HTMLParagraphElement>(null);
  const [nextProgress, setNextProgress] = useState(0);
  const [prevProgress, setPrevProgress] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const lightboxOpenRef = useRef(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    lightboxOpenRef.current = lightboxIndex !== null;
  }, [lightboxIndex]);

  const blocks = useMemo(() => buildBlocks(project.images), [project.images]);
  const ordered = useMemo(() => getOrderedProjects(projects), [projects]);
  const projectIndex = ordered.findIndex((entry) => entry.slug === project.slug);
  const nextProject =
    projectIndex >= 0 ? ordered[(projectIndex + 1) % ordered.length] : null;
  const prevProject =
    projectIndex >= 0
      ? ordered[(projectIndex - 1 + ordered.length) % ordered.length]
      : null;

  const goTo = useCallback(
    (slug: string | undefined) => {
      if (!slug || slug === project.slug || navigatingRef.current) return;
      navigatingRef.current = true;
      onAdvanceToNext(project.slug, slug, () => {});
    },
    [onAdvanceToNext, project.slug],
  );

  useLayoutEffect(() => {
    document.documentElement.dataset.projectCase = "1";
    clearWorkEntryCover();
    return () => {
      delete document.documentElement.dataset.projectCase;
    };
  }, []);

  useEffect(() => {
    if (deferHeroReady || introStartedRef.current) return;

    const column = columnRef.current;
    if (!column) return;

    let cancelled = false;

    const reveal = () => {
      if (cancelled || introStartedRef.current) return;
      introStartedRef.current = true;
      heroReadyRef.current = true;
      onInitialHeroReady?.();
    };

    const hero = column.querySelector<HTMLImageElement>(
      "[data-case-frame='0'] img",
    );
    if (!hero) {
      reveal();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      reveal();
    };
    const whenDecoded = () => {
      if (typeof hero.decode === "function") {
        hero.decode().then(finish, finish);
        return;
      }
      finish();
    };

    if (hero.complete && hero.naturalWidth > 0) {
      whenDecoded();
    } else {
      hero.addEventListener("load", whenDecoded, { once: true });
      hero.addEventListener("error", finish, { once: true });
    }
    const timer = window.setTimeout(finish, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      hero.removeEventListener("load", whenDecoded);
      hero.removeEventListener("error", finish);
    };
  }, [deferHeroReady, onInitialHeroReady, project.slug]);

  useEffect(() => {
    const root = scrollRootRef.current;
    const rail = railInnerRef.current;
    const frame = frameRef.current;
    if (!root) return;

    const sync = () => {
      const max = root.scrollHeight - root.clientHeight;
      const ratio = max <= 0 ? 0 : root.scrollTop / max;
      // Avoid React re-renders of the image tree on every scroll tick.
      if (progressLabelRef.current) {
        progressLabelRef.current.textContent = `${Math.round(ratio * 100)} %`;
      }
      const nextAtEnd =
        root.scrollTop + root.clientHeight >= root.scrollHeight - EDGE_PX;
      const nextAtStart = root.scrollTop <= EDGE_PX;
      setAtEnd((prev) => (prev === nextAtEnd ? prev : nextAtEnd));
      setAtStart((prev) => (prev === nextAtStart ? prev : nextAtStart));
      if (rail && frame && rail.offsetHeight > 0) {
        const travel = Math.max(0, rail.offsetHeight - frame.offsetHeight);
        const frameY = ratio * travel;
        frame.style.transform = `translateY(${frameY}px) scale(1.1)`;

        // The strip is scaled from its center. When that visual is taller than
        // the screen, slide it with the scroll so the frame stays in view.
        const scale = Number.parseFloat(getComputedStyle(rail).scale) || 1;
        const visualHeight = rail.offsetHeight * scale;
        const viewportH = window.innerHeight;
        // The frame scales from its top-left, so it hangs past the last thumb.
        const frameOverflow = frame.offsetHeight * scale * 0.1;
        const frameVisualCenter = (frameY + frame.offsetHeight / 2) * scale;
        const defaultTop = (viewportH - visualHeight) / 2;
        const desiredTop = viewportH / 2 - frameVisualCenter;
        const minTop = viewportH - visualHeight - frameOverflow;
        const clampedTop =
          visualHeight + frameOverflow <= viewportH
            ? defaultTop
            : Math.min(0, Math.max(minTop, desiredTop));
        const shift = clampedTop - defaultTop;
        rail.style.translate = shift ? `0 ${shift}px` : "";
      }
    };

    sync();
    root.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(root);
    if (columnRef.current) observer.observe(columnRef.current);
    if (rail) observer.observe(rail);
    return () => {
      root.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [project.slug, scrollRootRef]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_MQ);
    const apply = () => setMobile(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      navArmedRef.current = true;
    }, NAV_ARM_MS);
    return () => window.clearTimeout(timer);
  }, [project.slug]);

  const showCue = useCallback((direction: "next" | "prev") => {
    const cue = direction === "next" ? nextCueRef.current : prevCueRef.current;
    const label =
      direction === "next" ? nextLabelRef.current : prevLabelRef.current;
    const shown = direction === "next" ? nextShownRef : prevShownRef;
    if (!cue || !label || shown.current) return;
    shown.current = true;
    gsap.killTweensOf([cue, label]);
    gsap.to(cue, { opacity: 1, duration: 0.3, ease: "power2.out" });
    gsap.fromTo(
      label,
      { y: direction === "next" ? "50%" : "-50%", filter: "blur(2px)" },
      { y: "0%", filter: "blur(0px)", duration: 0.6, delay: 0.1, ease: "power2.out" },
    );
  }, []);

  const hideCue = useCallback((direction: "next" | "prev") => {
    const cue = direction === "next" ? nextCueRef.current : prevCueRef.current;
    const label =
      direction === "next" ? nextLabelRef.current : prevLabelRef.current;
    const veil = direction === "next" ? nextVeilRef.current : prevVeilRef.current;
    const shown = direction === "next" ? nextShownRef : prevShownRef;
    const travel = direction === "next" ? nextTravelRef : prevTravelRef;
    if (!shown.current) return;
    shown.current = false;
    travel.current = 0;
    if (direction === "next") setNextProgress(0);
    else setPrevProgress(0);
    if (cue) gsap.to(cue, { opacity: 0, duration: 0.3, delay: 0.1, ease: "power2.out" });
    if (label) {
      gsap.to(label, {
        y: direction === "next" ? "-50%" : "50%",
        filter: "blur(2px)",
        duration: 0.4,
        ease: "power2.out",
      });
    }
    if (veil) gsap.to(veil, { opacity: 0, duration: 0.5, ease: "power2.out" });
  }, []);

  useEffect(() => {
    const root = scrollRootRef.current;
    if (!root) return;

    const atBottomEdge = () =>
      root.scrollTop + root.clientHeight >= root.scrollHeight - EDGE_PX;
    const atTopEdge = () => root.scrollTop <= EDGE_PX;

    const applyTravel = (
      direction: "next" | "prev",
      delta: number,
      threshold: number,
    ) => {
      const project = direction === "next" ? nextProject : prevProject;
      if (!project) return;
      const travel = direction === "next" ? nextTravelRef : prevTravelRef;
      const veil = direction === "next" ? nextVeilRef : prevVeilRef;
      const setProgress = direction === "next" ? setNextProgress : setPrevProgress;
      showCue(direction);
      travel.current = Math.max(0, travel.current + delta);
      const value = Math.min((travel.current / threshold) * 100, 100);
      setProgress(value);
      if (veil.current) {
        veil.current.style.opacity = String(value / 100 / 3);
      }
      if (value >= 100) goTo(project.slug);
    };

    const onWheel = (event: WheelEvent) => {
      if (lightboxOpenRef.current || !navArmedRef.current || navigatingRef.current) return;
      const atBottom = atBottomEdge();
      const atTop = atTopEdge();

      if (atBottom && event.deltaY > 0 && nextProject) {
        event.preventDefault();
        applyTravel("next", event.deltaY, WHEEL_TRAVEL);
        return;
      }

      if (atTop && event.deltaY < 0 && prevProject) {
        event.preventDefault();
        applyTravel("prev", Math.abs(event.deltaY), WHEEL_TRAVEL);
        return;
      }

      if (nextTravelRef.current > 0 && !atBottom) hideCue("next");
      if (prevTravelRef.current > 0 && root.scrollTop > EDGE_PX) hideCue("prev");
    };

    let touchY = 0;

    const onTouchStart = (event: TouchEvent) => {
      if (lightboxOpenRef.current || !navArmedRef.current || navigatingRef.current) return;
      touchY = event.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (lightboxOpenRef.current || !navArmedRef.current || navigatingRef.current) return;
      const y = event.touches[0]?.clientY;
      if (y == null) return;
      const dy = touchY - y; // finger up → positive → continue downward
      touchY = y;

      const atBottom = atBottomEdge();
      const atTop = atTopEdge();

      // Match desktop: only accumulate progress while continuing past the edge.
      // Progress is stored across gestures until the user scrolls back into content.
      if (atBottom && dy > 0 && nextProject) {
        applyTravel("next", dy, TOUCH_TRAVEL);
        return;
      }

      if (atTop && dy < 0 && prevProject) {
        applyTravel("prev", Math.abs(dy), TOUCH_TRAVEL);
        return;
      }

      if (nextTravelRef.current > 0 && !atBottom) hideCue("next");
      if (prevTravelRef.current > 0 && root.scrollTop > EDGE_PX) hideCue("prev");
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
    };
  }, [
    goTo,
    hideCue,
    nextProject,
    prevProject,
    scrollRootRef,
    showCue,
  ]);

  const scrollToMedia = useCallback(
    (index: number) => {
      const root = scrollRootRef.current;
      const target = columnRef.current?.querySelector<HTMLElement>(
        `[data-case-frame="${index}"]`,
      );
      if (!root || !target) return;
      const rootRect = root.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const top =
        root.scrollTop + (targetRect.top - rootRect.top) - root.clientHeight / 4;
      const span = root.scrollHeight - root.clientHeight;
      gsap.to(root, {
        scrollTop: Math.max(0, top),
        duration: scrollDuration(targetRect.top - rootRect.top, span),
        ease: "power3.inOut",
      });
    },
    [scrollRootRef],
  );

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    const opener = openerRef.current;
    requestAnimationFrame(() => opener?.focus({ preventScroll: true }));
  }, []);

  const openLightbox = useCallback(
    (index: number, opener: HTMLButtonElement) => {
      openerRef.current = opener;
      setLightboxIndex(index);
    },
    [],
  );

  return (
    <>
    <div
      ref={caseRootRef}
      className="project-case"
      inert={lightboxIndex !== null ? true : undefined}
    >
      <div ref={nextVeilRef} className="project-case__veil" aria-hidden />
      <div ref={prevVeilRef} className="project-case__veil" aria-hidden />

      <section ref={columnRef} className="project-case__column">
        <header className="project-case__intro">
          <div className="project-case__intro-main">
            <div data-case-copy>
              <h1 className="project-case__title">{project.title}</h1>
            </div>
            <div data-case-copy>
              <p className="project-case__about">{messages.work.categories[project.category]}</p>
            </div>
          </div>
        </header>

        <div className="project-case__media">
          {blocks.map((block) => {
            if (block.type === "pair") {
              return (
                <div
                  key={`${block.left.id}-${block.right.id}`}
                  className={`project-case__pair${block.alignEnd ? " is-end" : ""}`}
                >
                  <div data-case-frame={block.mediaIndex} className="project-case__portrait">
                    <button
                      type="button"
                      className="project-case__zoom"
                      aria-label={formatMessage(messages.a11y.viewImage, {
                        current: block.mediaIndex + 1,
                      })}
                      onClick={(event) => openLightbox(block.mediaIndex, event.currentTarget)}
                    >
                      <ProjectPhoto
                        image={block.left}
                        alt={photographAlt}
                        eager={block.mediaIndex === 0}
                        early={block.mediaIndex < EARLY_FRAME_COUNT}
                        sizes="(max-width: 767px) 96vw, 25vw"
                        className="project-case__photo"
                      />
                    </button>
                  </div>
                  <div
                    data-case-frame={block.mediaIndex + 1}
                    className="project-case__portrait"
                  >
                    <button
                      type="button"
                      className="project-case__zoom"
                      aria-label={formatMessage(messages.a11y.viewImage, {
                        current: block.mediaIndex + 2,
                      })}
                      onClick={(event) =>
                        openLightbox(block.mediaIndex + 1, event.currentTarget)
                      }
                    >
                      <ProjectPhoto
                        image={block.right}
                        alt={photographAlt}
                        early={block.mediaIndex + 1 < EARLY_FRAME_COUNT}
                        sizes="(max-width: 767px) 96vw, 25vw"
                        className="project-case__photo"
                      />
                    </button>
                  </div>
                </div>
              );
            }
            const image = block.image;
            return (
              <div
                key={image.id}
                data-case-frame={block.mediaIndex}
                className={
                  block.type === "portrait"
                    ? "project-case__portrait is-single"
                    : "project-case__wide"
                }
              >
                <button
                  type="button"
                  className="project-case__zoom"
                  aria-label={formatMessage(messages.a11y.viewImage, {
                    current: block.mediaIndex + 1,
                  })}
                  onClick={(event) => openLightbox(block.mediaIndex, event.currentTarget)}
                >
                  <ProjectPhoto
                    image={image}
                    alt={photographAlt}
                    eager={block.mediaIndex === 0}
                    early={block.mediaIndex < EARLY_FRAME_COUNT}
                    sizes={
                      block.type === "portrait"
                        ? "(max-width: 767px) 96vw, 25vw"
                        : "(max-width: 767px) 96vw, 58vw"
                    }
                    className="project-case__photo"
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <nav ref={railRef} className="project-case__rail" aria-label={messages.a11y.projectImages}>
        <div ref={railInnerRef} className="project-case__rail-inner">
          <span ref={frameRef} className="project-case__rail-frame" aria-hidden />
          {project.images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              className="project-case__thumb"
              aria-label={formatMessage(messages.a11y.viewImage, {
                current: index + 1,
              })}
              onClick={() => scrollToMedia(index)}
            >
              <ProjectPhoto
                image={image}
                alt=""
                sizes={PROJECT_THUMB_SIZES}
                quality={GRID_IMAGE_QUALITY}
                derivative="grid"
                className="project-case__thumb-photo"
              />
            </button>
          ))}
        </div>
      </nav>

      <p ref={progressLabelRef} className="project-case__progress" aria-hidden>
        0 %
      </p>

      <div ref={prevCueRef} className="project-case__prev-cue">
        <p
          ref={prevLabelRef}
          className="project-case__cue-label"
          style={{
            backgroundImage: `linear-gradient(to right, var(--foreground) ${prevProgress}%, color-mix(in srgb, var(--foreground) 45%, transparent) ${prevProgress}%)`,
          }}
        >
          {messages.work.scrollUpPrev}
        </p>
      </div>
      <div ref={nextCueRef} className="project-case__next-cue">
        <div className="project-case__next-cue-row">
          <p ref={nextLabelRef} className="project-case__cue-label">
            {messages.work.scrollDownNext}
          </p>
          <TickProgress
            className="project-case__cue-track"
            value={nextProgress / 100}
          />
        </div>
      </div>
      {mobile ? (
        <div className="project-case__mobile-nav">
          {atStart && prevProject ? (
            <button type="button" onClick={() => goTo(prevProject.slug)}>
              {messages.work.prevProject}
            </button>
          ) : null}
          {atEnd && nextProject ? (
            <button type="button" onClick={() => goTo(nextProject.slug)}>
              {messages.work.nextProject}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
    {lightboxIndex !== null ? (
      <ProjectStoryLightbox
        images={project.images}
        initialIndex={lightboxIndex}
        onClose={closeLightbox}
      />
    ) : null}
    </>
  );
});
