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

import { COVER_IMAGE_QUALITY } from "@/lib/imageQuality";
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

function ProjectPhoto({
  image,
  priority = false,
  className,
  alt,
  sizes,
}: {
  image: AssetImage;
  priority?: boolean;
  className: string;
  alt: string;
  sizes: string;
}) {
  return (
    <Image
      src={image.url}
      alt={alt}
      width={image.width ?? 1920}
      height={image.height ?? 1080}
      quality={COVER_IMAGE_QUALITY}
      sizes={sizes}
      priority={priority}
      draggable={false}
      className={className}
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
  const navArmedRef = useRef(false);
  const navigatingRef = useRef(false);
  const nextTravelRef = useRef(0);
  const prevTravelRef = useRef(0);
  const nextShownRef = useRef(false);
  const prevShownRef = useRef(false);

  const [progress, setProgress] = useState(0);
  const [nextProgress, setNextProgress] = useState(0);
  const [prevProgress, setPrevProgress] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [atStart, setAtStart] = useState(true);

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
    if (deferHeroReady || heroReadyRef.current) return;
    heroReadyRef.current = true;
    onInitialHeroReady?.();
  }, [deferHeroReady, onInitialHeroReady, project.slug]);

  useLayoutEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const root = caseRootRef.current;
    const column = columnRef.current;
    const rail = railRef.current;
    if (!column || !root) return;

    const frames = Array.from(
      column.querySelectorAll<HTMLElement>("[data-case-frame]"),
    );
    const copy = Array.from(
      column.querySelectorAll<HTMLElement>("[data-case-copy]"),
    );

    if (reduce) {
      root.dataset.intro = "0";
      gsap.set([...frames, ...copy, rail].filter(Boolean), {
        opacity: 1,
        y: 0,
        filter: "none",
      });
      frames.forEach((frame) => {
        const photo = frame.querySelector("img");
        if (photo) gsap.set(photo, { scale: 1 });
      });
      return;
    }

    // CSS keeps these hidden until GSAP takes over — avoids a one-frame flash.
    root.dataset.intro = "1";
    gsap.set(frames, { opacity: 0, y: 75 });
    gsap.set(copy, { opacity: 0, y: 5, filter: "blur(4px)" });
    if (rail) gsap.set(rail, { opacity: 0, filter: "blur(5px)" });
    frames.forEach((frame) => {
      const photo = frame.querySelector("img");
      if (photo) gsap.set(photo, { scale: 1.15 });
    });
    root.dataset.intro = "0";

    const tweens: gsap.core.Tween[] = [];
    copy.forEach((el, index) => {
      tweens.push(
        gsap.to(el, {
          y: 0,
          opacity: 1,
          filter: "blur(0px)",
          duration: 1.75,
          delay: 0.2 + index * 0.05,
          ease: "power3.out",
        }),
      );
    });
    frames.forEach((frame) => {
      const index = Number(frame.dataset.caseFrame ?? 0);
      const delay = 0.12 + index * 0.1;
      tweens.push(
        gsap.to(frame, {
          opacity: 1,
          y: 0,
          duration: 1.5,
          delay,
          ease: "power3.out",
        }),
      );
      const photo = frame.querySelector("img");
      if (photo) {
        tweens.push(
          gsap.to(photo, {
            scale: 1,
            duration: 1.75,
            delay,
            ease: "power3.out",
          }),
        );
      }
    });
    if (rail) {
      tweens.push(
        gsap.to(rail, {
          opacity: 1,
          filter: "blur(0px)",
          duration: 1.75,
          delay: 0.08,
          ease: "power3.inOut",
        }),
      );
    }

    return () => {
      tweens.forEach((tween) => tween.kill());
    };
  }, [project.slug]);

  useEffect(() => {
    const root = scrollRootRef.current;
    const rail = railInnerRef.current;
    const frame = frameRef.current;
    if (!root) return;

    const sync = () => {
      const max = root.scrollHeight - root.clientHeight;
      const ratio = max <= 0 ? 0 : root.scrollTop / max;
      setProgress(Math.round(ratio * 100));
      setAtEnd(root.scrollTop + root.clientHeight >= root.scrollHeight - EDGE_PX);
      setAtStart(root.scrollTop <= EDGE_PX);
      if (rail && frame) {
        const travel = Math.max(0, rail.offsetHeight - frame.offsetHeight);
        frame.style.transform = `translateY(${ratio * travel}px) scale(1.1)`;
      }
    };

    sync();
    root.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(root);
    if (columnRef.current) observer.observe(columnRef.current);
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
      if (!navArmedRef.current || navigatingRef.current) return;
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
    let touchTracking: "next" | "prev" | null = null;

    const onTouchStart = (event: TouchEvent) => {
      if (!navArmedRef.current || navigatingRef.current) return;
      touchY = event.touches[0]?.clientY ?? 0;
      touchTracking = null;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!navArmedRef.current || navigatingRef.current) return;
      const y = event.touches[0]?.clientY;
      if (y == null) return;
      const dy = touchY - y; // finger up → positive → continue downward
      touchY = y;

      const atBottom = atBottomEdge();
      const atTop = atTopEdge();

      if (
        nextProject &&
        (touchTracking === "next" || (!touchTracking && atBottom && dy > 0))
      ) {
        touchTracking = "next";
        applyTravel("next", dy, TOUCH_TRAVEL);
        if (nextTravelRef.current <= 0) {
          hideCue("next");
          touchTracking = null;
        }
        return;
      }

      if (
        prevProject &&
        (touchTracking === "prev" || (!touchTracking && atTop && dy < 0))
      ) {
        touchTracking = "prev";
        applyTravel("prev", -dy, TOUCH_TRAVEL);
        if (prevTravelRef.current <= 0) {
          hideCue("prev");
          touchTracking = null;
        }
        return;
      }

      if (nextTravelRef.current > 0 && !atBottom) hideCue("next");
      if (prevTravelRef.current > 0 && root.scrollTop > EDGE_PX) hideCue("prev");
    };

    const onTouchEnd = () => {
      if (
        touchTracking === "next" &&
        nextTravelRef.current > 0 &&
        nextTravelRef.current < TOUCH_TRAVEL
      ) {
        hideCue("next");
      }
      if (
        touchTracking === "prev" &&
        prevTravelRef.current > 0 &&
        prevTravelRef.current < TOUCH_TRAVEL
      ) {
        hideCue("prev");
      }
      touchTracking = null;
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: true });
    root.addEventListener("touchend", onTouchEnd, { passive: true });
    root.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchEnd);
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

  return (
    <div ref={caseRootRef} className="project-case" data-intro="1">
      <div ref={nextVeilRef} className="project-case__veil" aria-hidden />
      <div ref={prevVeilRef} className="project-case__veil" aria-hidden />

      <section ref={columnRef} className="project-case__column">
        <header className="project-case__intro">
          <div className="project-case__intro-main">
            <div data-case-copy>
              <h1 className="project-case__title">{project.title}</h1>
            </div>
            <div data-case-copy>
              <p className="project-case__about">{project.category}</p>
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
                    <ProjectPhoto
                      image={block.left}
                      alt={`${project.title} photograph`}
                      sizes="(max-width: 767px) 100vw, 25vw"
                      className="project-case__photo"
                    />
                  </div>
                  <div
                    data-case-frame={block.mediaIndex + 1}
                    className="project-case__portrait"
                  >
                    <ProjectPhoto
                      image={block.right}
                      alt={`${project.title} photograph`}
                      sizes="(max-width: 767px) 100vw, 25vw"
                      className="project-case__photo"
                    />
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
                <ProjectPhoto
                  image={image}
                  alt={`${project.title} photograph`}
                  priority={block.mediaIndex === 0}
                  sizes={
                    block.type === "portrait"
                      ? "(max-width: 767px) 100vw, 25vw"
                      : "(max-width: 767px) 100vw, 58vw"
                  }
                  className="project-case__photo"
                />
              </div>
            );
          })}
        </div>
      </section>

      <nav ref={railRef} className="project-case__rail" aria-label="Project images">
        <div ref={railInnerRef} className="project-case__rail-inner">
          <span ref={frameRef} className="project-case__rail-frame" aria-hidden />
          {project.images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              className="project-case__thumb"
              aria-label={`View image ${index + 1}`}
              onClick={() => scrollToMedia(index)}
            >
              <ProjectPhoto
                image={image}
                alt=""
                sizes="96px"
                className="project-case__thumb-photo"
              />
            </button>
          ))}
        </div>
      </nav>

      <p className="project-case__progress" aria-hidden>
        {progress} %
      </p>

      <div ref={prevCueRef} className="project-case__prev-cue">
        <p
          ref={prevLabelRef}
          className="project-case__cue-label"
          style={{
            backgroundImage: `linear-gradient(to right, var(--foreground) ${prevProgress}%, color-mix(in srgb, var(--foreground) 45%, transparent) ${prevProgress}%)`,
          }}
        >
          Scroll up to previous project
        </p>
      </div>
      <div ref={nextCueRef} className="project-case__next-cue">
        <p ref={nextLabelRef} className="project-case__cue-label">
          Scroll down to next project
        </p>
        <span className="project-case__cue-track" aria-hidden>
          <span
            className="project-case__cue-fill"
            style={{ width: `${nextProgress}%` }}
          />
        </span>
      </div>
      {mobile ? (
        <div className="project-case__mobile-nav">
          {atStart && prevProject ? (
            <button type="button" onClick={() => goTo(prevProject.slug)}>
              Previous project
            </button>
          ) : null}
          {atEnd && nextProject ? (
            <button type="button" onClick={() => goTo(nextProject.slug)}>
              Next project
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
