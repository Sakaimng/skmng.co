import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";

import type { ProjectGalleryFormat } from "@/lib/projectGallery";
import {
  applyImageOptimizerFallback,
  markImageLoadFailed,
} from "@/lib/imageOptimizerFallback";

export type ProjectGalleryItem = {
  slug: string;
  format: ProjectGalleryFormat;
  src: string;
  /** JPEG sibling if the WebP derivative 404s. */
  fallbackSrc?: string;
  srcSet?: string;
  sizes?: string;
  /** Intrinsic image size; corrected from the decoded image on load. */
  width: number;
  height: number;
};

type ProjectGalleryEngineOptions = {
  root: HTMLElement;
  items: ProjectGalleryItem[];
  onOpen: (slug: string) => void;
};

type Vec2 = { x: number; y: number };

type PlaneSize = { width: number; height: number };

type PlaneUniforms = {
  opacity: number;
  /** Fraction of the cover-fitted image shown (1 = full cover, 0.8 = zoomed in). */
  zoom: number;
  /** Mix toward the solid loader colour (1 = solid square). */
  black: number;
  parallaxX: number;
  parallaxY: number;
};

type Plane = {
  el: HTMLDivElement;
  media: HTMLImageElement;
  tint: HTMLDivElement;
  src: string;
  fallbackSrc?: string;
  srcSet?: string;
  sizes?: string;
  srcAttached: boolean;
  slug: string;
  format: ProjectGalleryFormat;
  imageAspect: number;
  realWidth: number;
  realHeight: number;
  /** Rest position on the strip before the scroll offset is applied. */
  base: Vec2;
  /** Centre-relative position, y up. */
  position: Vec2;
  /** Rendered size in px. */
  scale: Vec2;
  uniforms: PlaneUniforms;
  ratioX: number;
  ratioY: number;
  rendered: {
    width: number;
    height: number;
    transform: string;
    media: string;
    opacity: number;
    black: number;
    visible: boolean;
  };
};

/** Array slot that sits on the centre line; the first project is rotated into it. */
const REFERENCE_INDEX = 5;
const FRAME_MS = 1000 / 60;
const MAX_FRAME_MS = 100;
const MOBILE_MAX_WIDTH = 768;
const PLANE_DISTANCE = 0;
const MAX_COPIES = 8;

const REST_ZOOM = 0.8;
const LOADER_SQUARE_PX = 8;
const LOADER_SPREAD_PX = 32;
/** Short beat so the stage can paint before the first-visit loader bar. */
const FIRST_LOAD_DELAY_MS = 180;
const LOAD_SAFETY_MS = 8000;

const WHEEL_MULTIPLIER = 0.03;
const DRAG_MULTIPLIER = 0.1;
const TOUCH_MULTIPLIER = 0.2;
const DELTA_DECAY = 0.97;
const DELTA_DECAY_MOBILE = 0.92;
const STOP_THRESHOLD = 0.001;
const SCROLL_SNAP_DELAY_MS = 500;
const DRAG_SNAP_DELAY_MS = 1000;
const SNAP_DURATION_S = 0.8;
const SNAP_EASE = "power2.out";
const MOVE_THRESHOLD_PX = 5;
const CLICK_MAX_MS = 300;

const PARALLAX_Y = 0.6;
const PARALLAX_X = 0.4;
/** Mobile travel basis as a multiple of the screen extent (desktop ≈ 1.6 × height). */
const MOBILE_PARALLAX_BASIS = 1.6;

const LIST_REST_OPACITY = 0.3;
const LIST_HOVER_OPACITY = 0.75;

/**
 * Column spans as a % of the viewport width — keep in sync with the
 * `--pg-span-*` custom properties on `.project-gallery` in globals.css.
 */
const SPANS = {
  mobile: [0, 14.177777777777777, 30.488888888888887, 46.8, 63.11111111111111],
  tablet: [
    0, 7.204861111111112, 15.45138888888889, 23.697916666666664,
    31.944444444444446,
  ],
  desktop: [
    0, 7.731481481481481, 16.01851851851852, 24.305555555555554,
    32.59259259259259,
  ],
} as const;

/** The full loader sequence runs once per page load; later visits use the short fade. */
let introPlayed = false;

function spanWidth(span: 1 | 2 | 3 | 4, viewportWidth: number) {
  const table =
    viewportWidth >= 1024
      ? SPANS.desktop
      : viewportWidth >= 768
        ? SPANS.tablet
        : SPANS.mobile;
  return (table[span] / 100) * viewportWidth;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function verticalPosition(
  index: number,
  reference: number,
  sizes: number[],
  multiplier = 1,
): Vec2 {
  if (index === reference) return { x: 0, y: 0 };
  let distance = (sizes[reference] * multiplier) / 2 + PLANE_DISTANCE;
  if (index < reference) {
    for (let i = reference - 1; i > index; i--) {
      distance += sizes[i] * multiplier + PLANE_DISTANCE;
    }
    return { x: 0, y: distance + (sizes[index] * multiplier) / 2 };
  }
  for (let i = reference + 1; i < index; i++) {
    distance += sizes[i] * multiplier + PLANE_DISTANCE;
  }
  return { x: 0, y: -(distance + (sizes[index] * multiplier) / 2) };
}

function horizontalPosition(
  index: number,
  reference: number,
  sizes: number[],
  multiplier = 1,
): Vec2 {
  const vertical = verticalPosition(index, reference, sizes, multiplier);
  return { x: -vertical.y, y: 0 };
}

function whenImageReady(image: HTMLImageElement): Promise<void> {
  return new Promise((resolve) => {
    const done = () => resolve();
    const decode = () => {
      if (typeof image.decode === "function") {
        image.decode().then(done, done);
        return;
      }
      done();
    };
    if (image.complete) {
      decode();
      return;
    }
    image.addEventListener("load", decode, { once: true });
    image.addEventListener("error", done, { once: true });
  });
}

function requireElement<T extends HTMLElement>(
  root: HTMLElement,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`ProjectGalleryEngine: missing ${selector}`);
  }
  return element;
}

/**
 * Drives the project directory: a centred, endlessly looping strip of project
 * images with inertial scroll that settles on the nearest project, a list that
 * tracks the centred project, a list ⇄ slider layout switch, and the centre
 * crosshair that opens the active project.
 */
export class ProjectGalleryEngine {
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly listItems: HTMLElement[];
  private readonly toggleList: HTMLElement;
  private readonly toggleSlider: HTMLElement;
  private readonly crosshair: HTMLElement;
  private readonly crosshairBox: HTMLElement;
  private readonly crosshairFill: HTMLElement;
  private readonly crosshairText: HTMLElement;
  private readonly loader: HTMLElement;
  private readonly loaderBar: HTMLElement;

  private readonly items: ProjectGalleryItem[];
  private readonly onOpen: (slug: string) => void;
  private readonly reduceMotion: boolean;
  private readonly scrollToProjectEase: gsap.EaseFunction;

  private planes: Plane[] = [];
  private copies = 1;
  private referenceIndex = 0;
  private sizes: Record<ProjectGalleryFormat, PlaneSize> = {
    portrait: { width: 0, height: 0 },
    landscape: { width: 0, height: 0 },
  };
  private viewport = { width: 0, height: 0, centerX: 0, centerY: 0 };
  private isMobile = false;

  private layoutAxis: "x" | "y" = "y";
  private layoutSign: 1 | -1 = 1;
  private layoutCycle = 0;

  private isVertical = true;
  private isTransition = false;
  private layoutReady = false;
  private controllersReady = false;
  private resizePending = false;
  private enabled = true;
  private destroyed = false;

  private activePlane: Plane | null = null;
  private lastNearestIndex = -1;

  private scroll = { offset: 0, delta: 0 };
  private snapTween: gsap.core.Tween | null = null;
  private scrollTimeout: number | null = null;
  private isNavigating = false;

  private drag = {
    active: false,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    totalDistance: 0,
  };

  private pointer = { x: 1e4, y: 1e4, blocked: false };
  private isHoveringActive = false;
  private cursor = "";

  private introTimeline: gsap.core.Timeline | null = null;
  private transitionTimeline: gsap.core.Timeline | null = null;
  private loadTimeout: number | null = null;
  private loadSafetyTimeout: number | null = null;
  private frameRequest: number | null = null;

  constructor({ root, items, onOpen }: ProjectGalleryEngineOptions) {
    gsap.registerPlugin(CustomEase);

    this.root = root;
    this.items = items;
    this.onOpen = onOpen;
    this.stage = requireElement(root, "[data-pg-stage]");
    this.listEl = requireElement(root, "[data-pg-list]");
    this.listItems = Array.from(
      root.querySelectorAll<HTMLElement>("[data-pg-item]"),
    );
    this.toggleList = requireElement(root, '[data-pg-toggle="list"]');
    this.toggleSlider = requireElement(root, '[data-pg-toggle="slider"]');
    this.crosshair = requireElement(root, "[data-pg-crosshair]");
    this.crosshairBox = requireElement(root, "[data-pg-crosshair-box]");
    this.crosshairFill = requireElement(root, "[data-pg-crosshair-fill]");
    this.crosshairText = requireElement(root, "[data-pg-crosshair-text]");
    this.loader = requireElement(root, "[data-pg-loader]");
    this.loaderBar = requireElement(root, "[data-pg-loader-bar]");

    this.reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    this.scrollToProjectEase = CustomEase.create(
      "projectGalleryScrollTo",
      ".215, .61, .355, 1",
    );

    this.measureViewport();
    this.initSizes();
    this.copies = this.requiredCopies();
    this.buildPlanes();
    this.resetChrome();
    this.setLayoutAttribute();

    gsap.ticker.add(this.tick);
    window.addEventListener("resize", this.onResize);
    this.toggleList.addEventListener("click", this.onListToggle);
    this.toggleSlider.addEventListener("click", this.onSliderToggle);

    this.load();
  }

  setEnabled(enabled: boolean) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (enabled) return;
    this.drag.active = false;
    this.clearScheduledSnap();
    this.scroll.delta = 0;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;

    gsap.ticker.remove(this.tick);
    window.removeEventListener("resize", this.onResize);
    this.toggleList.removeEventListener("click", this.onListToggle);
    this.toggleSlider.removeEventListener("click", this.onSliderToggle);
    this.removeControllers();

    if (this.loadTimeout != null) window.clearTimeout(this.loadTimeout);
    if (this.loadSafetyTimeout != null) {
      window.clearTimeout(this.loadSafetyTimeout);
    }
    if (this.frameRequest != null) cancelAnimationFrame(this.frameRequest);
    this.clearScheduledSnap();
    this.killSnap();

    this.introTimeline?.kill();
    this.introTimeline = null;
    this.transitionTimeline?.kill();
    this.transitionTimeline = null;

    this.removePlanes();

    // Hand the React-owned nodes back in their stylesheet state.
    const chrome = [
      this.listEl,
      ...this.listItems,
      this.toggleList,
      this.toggleSlider,
      this.crosshair,
      this.crosshairBox,
      this.crosshairFill,
      this.crosshairText,
      this.loader,
      this.loaderBar,
    ];
    gsap.killTweensOf(chrome);
    gsap.set(chrome, { clearProps: "all" });
    for (const item of this.listItems) delete item.dataset.isHovered;
    this.stage.style.visibility = "";
    this.root.style.cursor = "";
    this.isVertical = true;
    this.setLayoutAttribute();
  }

  /* ── Sizes ─────────────────────────────────────────────────────────────── */

  private measureViewport() {
    const rect = this.stage.getBoundingClientRect();
    this.viewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      centerX: rect.width / 2,
      centerY: rect.height / 2,
    };
    this.isMobile = window.innerWidth <= MOBILE_MAX_WIDTH;
  }

  private initSizes() {
    const { width, height } = this.viewport;
    const available = 0.8 * height;
    const landscapeWidth = this.isMobile ? width - 16 : spanWidth(3, width);
    const portraitWidth = this.isMobile
      ? spanWidth(4, width)
      : spanWidth(2, width);

    const portraitTooTall =
      !this.isMobile && 1.5 * portraitWidth * 2 > available;
    const portraitHeight = portraitTooTall
      ? available / 2
      : portraitWidth * (this.isMobile ? 1.45 : 1.5);
    const landscapeHeight =
      (landscapeWidth / 1.75) * 2 > available
        ? available / 2
        : landscapeWidth / 1.75;

    this.sizes = {
      portrait: { width: portraitWidth, height: portraitHeight },
      landscape: { width: landscapeWidth, height: landscapeHeight },
    };
  }

  /** Repeat the project set until a full loop is longer than the viewport. */
  private requiredCopies() {
    if (!this.items.length) return 1;
    let listExtent = 0;
    let sliderExtent = 0;
    let tallest = 0;
    let widest = 0;
    for (const item of this.items) {
      const size = this.sizes[item.format];
      listExtent += size.height + PLANE_DISTANCE;
      sliderExtent += size.width * 2 + PLANE_DISTANCE;
      tallest = Math.max(tallest, size.height);
      widest = Math.max(widest, size.width * 2);
    }
    if (listExtent <= 0 || sliderExtent <= 0) return 1;
    const needList = (this.viewport.height + tallest) * 1.1;
    const needSlider = (this.viewport.width + widest) * 1.1;
    return clamp(
      Math.max(
        Math.ceil(needList / listExtent),
        Math.ceil(needSlider / sliderExtent),
      ),
      1,
      MAX_COPIES,
    );
  }

  /* ── Planes ────────────────────────────────────────────────────────────── */

  private buildPlanes() {
    const sequence: ProjectGalleryItem[] = [];
    for (let copy = 0; copy < this.copies; copy++) {
      sequence.push(...this.items);
    }
    const count = sequence.length;
    this.referenceIndex = Math.min(REFERENCE_INDEX, Math.max(0, count - 1));

    // Rotate so the first project lands on the centre slot.
    const shift = count - this.referenceIndex;
    const ordered = sequence.map((_, index) => sequence[(shift + index) % count]);

    const heights = ordered.map((item) => this.sizes[item.format].height);
    const fragment = document.createDocumentFragment();

    this.planes = ordered.map((item, index) => {
      const size = this.sizes[item.format];
      const el = document.createElement("div");
      el.className = "project-gallery__plane";

      const media = document.createElement("img");
      media.className = "project-gallery__media";
      media.alt = "";
      media.decoding = "async";
      media.draggable = false;

      const tint = document.createElement("div");
      tint.className = "project-gallery__tint";

      el.append(media, tint);
      fragment.append(el);

      const rest = verticalPosition(index, this.referenceIndex, heights, 1);
      const plane: Plane = {
        el,
        media,
        tint,
        src: item.src,
        fallbackSrc: item.fallbackSrc,
        srcSet: item.srcSet,
        sizes: item.sizes,
        srcAttached: false,
        slug: item.slug,
        format: item.format,
        imageAspect:
          item.width > 0 && item.height > 0 ? item.width / item.height : 1.5,
        realWidth: size.width,
        realHeight: size.height,
        base: { ...rest },
        position: { ...rest },
        scale: { x: size.width, y: size.height },
        uniforms: {
          opacity: 1,
          zoom: 0.4,
          black: 1,
          parallaxX: 0,
          parallaxY: 0,
        },
        ratioX: 1,
        ratioY: 1,
        rendered: {
          width: -1,
          height: -1,
          transform: "",
          media: "",
          opacity: -1,
          black: -1,
          visible: true,
        },
      };
      return plane;
    });

    this.stage.append(fragment);
    this.setLayoutBase();
    for (const plane of this.planes) {
      plane.position = this.restPosition(plane.base);
    }
  }

  /**
   * Where a base position sits once folded into the loop, so planes are spread
   * evenly either side of the centre instead of piling up on one side.
   */
  private restPosition(base: Vec2, vertical = this.isVertical): Vec2 {
    const cycle = this.cycleFor(vertical);
    if (cycle <= 0) return { ...base };
    const fold = (value: number) =>
      value - cycle * Math.floor((value + cycle / 2) / cycle);
    return vertical
      ? { x: base.x, y: fold(base.y) }
      : { x: fold(base.x), y: base.y };
  }

  private cycleFor(vertical: boolean) {
    return this.planes.reduce(
      (total, plane) =>
        total +
        (vertical ? plane.realHeight : plane.realWidth * 2) +
        PLANE_DISTANCE,
      0,
    );
  }

  private removePlanes() {
    for (const plane of this.planes) {
      gsap.killTweensOf([plane.position, plane.scale, plane.uniforms]);
      plane.el.remove();
    }
    this.planes = [];
    this.activePlane = null;
  }

  /** Request the photograph only once the plane is near the viewport. */
  private attachSource(plane: Plane) {
    if (plane.srcAttached) return;
    plane.srcAttached = true;
    const media = plane.media;
    if (plane.sizes) media.sizes = plane.sizes;
    if (plane.srcSet) media.srcset = plane.srcSet;
    const nearest = this.planes.reduce((best, candidate) => {
      const bestDistance = Math.hypot(best.position.x, best.position.y);
      const nextDistance = Math.hypot(candidate.position.x, candidate.position.y);
      return nextDistance < bestDistance ? candidate : best;
    }, plane);
    media.fetchPriority = plane === nearest ? "high" : "low";
    // WebP derivative 404 → JPEG mid. Optimizer 402 → raw /assets.
    media.addEventListener("error", () => {
      if (
        plane.fallbackSrc &&
        media.dataset.skmngDerivFallback !== "1" &&
        media.src !== plane.fallbackSrc
      ) {
        media.dataset.skmngDerivFallback = "1";
        media.removeAttribute("srcset");
        media.src = plane.fallbackSrc;
        return;
      }
      if (applyImageOptimizerFallback(media)) return;
      markImageLoadFailed(media);
    });
    media.src = plane.src;
  }

  private planeNearPreload(plane: Plane) {
    const { centerX, centerY, width, height } = this.viewport;
    const planeWidth = plane.scale.x;
    const planeHeight = plane.scale.y;
    const left = centerX + plane.position.x - planeWidth / 2;
    const top = centerY - plane.position.y - planeHeight / 2;
    return (
      left < width * 2 &&
      left + planeWidth > -width &&
      top < height * 2 &&
      top + planeHeight > -height
    );
  }

  /** Size the image box so it cover-fits the plane's current shape. */
  private updateMediaBox(plane: Plane) {
    const planeAspect =
      plane.scale.y > 0 ? plane.scale.x / plane.scale.y : plane.imageAspect;
    plane.ratioX = Math.min(planeAspect / plane.imageAspect, 1);
    plane.ratioY = Math.min(plane.imageAspect / planeAspect, 1);
    const widthPercent = 100 / plane.ratioX;
    const heightPercent = 100 / plane.ratioY;
    const style = plane.media.style;
    style.width = `${widthPercent}%`;
    style.height = `${heightPercent}%`;
    style.left = `${(100 - widthPercent) / 2}%`;
    style.top = `${(100 - heightPercent) / 2}%`;
  }

  private readImageAspect(plane: Plane) {
    const { naturalWidth, naturalHeight } = plane.media;
    if (naturalWidth > 0 && naturalHeight > 0) {
      plane.imageAspect = naturalWidth / naturalHeight;
      // Force the next render to refit the image box.
      plane.rendered.width = -1;
    }
  }

  /* ── Layout ────────────────────────────────────────────────────────────── */

  private basePositionFor(
    index: number,
    vertical: boolean,
    planes: Plane[] = this.planes,
  ): Vec2 {
    return vertical
      ? verticalPosition(
          index,
          this.referenceIndex,
          planes.map((plane) => plane.realHeight),
          1,
        )
      : horizontalPosition(
          index,
          this.referenceIndex,
          planes.map((plane) => plane.realWidth),
          2,
        );
  }

  private setLayoutBase() {
    const vertical = this.isVertical;
    this.planes.forEach((plane, index) => {
      plane.base = this.basePositionFor(index, vertical);
    });
    this.layoutAxis = vertical ? "y" : "x";
    this.layoutSign = vertical ? 1 : -1;
    this.layoutCycle = this.cycleFor(vertical);
  }

  private applyLayout(offset: number) {
    const cycle = this.layoutCycle;
    if (cycle <= 0) return;
    const half = cycle / 2;
    const axis = this.layoutAxis;
    for (const plane of this.planes) {
      let value = plane.base[axis] + this.layoutSign * offset;
      value -= cycle * Math.floor((value + half) / cycle);
      plane.position.x = plane.base.x;
      plane.position.y = plane.base.y;
      plane.position[axis] = value;
    }
  }

  private offsetToCenterBase(plane: Plane) {
    return -this.layoutSign * plane.base[this.layoutAxis];
  }

  /** Offset that centres `plane`, picking the loop nearest to the current offset. */
  private offsetToCenter(plane: Plane, current: number) {
    const base = this.offsetToCenterBase(plane);
    if (this.layoutCycle <= 0) return base;
    return (
      base +
      this.layoutCycle * Math.round((current - base) / this.layoutCycle)
    );
  }

  private nearestPlane(): Plane | null {
    let nearest: Plane | null = null;
    let best = Infinity;
    for (const plane of this.planes) {
      const distance = Math.abs(
        this.isVertical ? plane.position.y : plane.position.x,
      );
      if (distance < best) {
        best = distance;
        nearest = plane;
      }
    }
    return nearest;
  }

  private closestPlaneForSlug(slug: string): Plane | null {
    let closest: Plane | null = null;
    let best = Infinity;
    for (const plane of this.planes) {
      if (plane.slug !== slug) continue;
      const distance = Math.abs(
        this.isVertical ? plane.position.y : plane.position.x,
      );
      if (distance < best) {
        best = distance;
        closest = plane;
      }
    }
    return closest;
  }

  private planeAt(clientX: number, clientY: number): Plane | null {
    const { centerX, centerY } = this.viewport;
    for (const plane of this.planes) {
      if (plane.uniforms.opacity <= 0) continue;
      const left = centerX + plane.position.x - plane.scale.x / 2;
      const top = centerY - plane.position.y - plane.scale.y / 2;
      if (
        clientX >= left &&
        clientX <= left + plane.scale.x &&
        clientY >= top &&
        clientY <= top + plane.scale.y
      ) {
        return plane;
      }
    }
    return null;
  }

  /* ── Loading + intro ───────────────────────────────────────────────────── */

  private resetChrome() {
    this.stage.style.visibility = "hidden";
    gsap.set(this.listEl, { opacity: 0, pointerEvents: "none" });
    gsap.set(this.listItems, { opacity: 0 });
    gsap.set([this.toggleList, this.toggleSlider], {
      opacity: 0,
      pointerEvents: "none",
    });
    gsap.set(this.crosshair, { opacity: 0 });
    // Centring is stated explicitly so it scales with the box as it grows.
    const centred = { xPercent: -50, yPercent: -50, x: 0, y: 0 };
    gsap.set(this.crosshairBox, {
      ...centred,
      width: LOADER_SQUARE_PX,
      height: LOADER_SQUARE_PX,
      rotate: 0,
    });
    gsap.set(this.crosshairFill, { ...centred, clipPath: "inset(100%)" });
    gsap.set(this.crosshairText, { y: "100%" });
    gsap.set(this.loader, { opacity: 1, display: "block" });
    gsap.set(this.loaderBar, { scaleY: 0, transformOrigin: "50% 100%" });
  }

  private load() {
    const firstVisit = !introPlayed && !this.reduceMotion;

    const start = () => {
      this.loadTimeout = null;
      this.applyLayout(this.scroll.offset);

      // Unique project thumbs only — copies share the same file and would
      // inflate the loader gate without attaching a real src first.
      const uniqueBySlug = new Map<string, Plane>();
      for (const plane of this.planes) {
        if (!uniqueBySlug.has(plane.slug)) uniqueBySlug.set(plane.slug, plane);
      }

      const nearbySlugs = new Set<string>();
      for (const plane of this.planes) {
        if (this.planeNearPreload(plane)) nearbySlugs.add(plane.slug);
      }

      const waitPlanes: Plane[] = [];
      for (const slug of nearbySlugs) {
        const plane = this.closestPlaneForSlug(slug) ?? uniqueBySlug.get(slug);
        if (plane) waitPlanes.push(plane);
      }
      // Viewport not measured yet, or nothing in range — keep the old full gate.
      const gate = waitPlanes.length > 0 ? waitPlanes : [...uniqueBySlug.values()];
      const total = gate.length;
      let loaded = 0;
      let finished = false;

      const attachRest = () => {
        for (const plane of uniqueBySlug.values()) {
          const closest = this.closestPlaneForSlug(plane.slug) ?? plane;
          this.attachSource(closest);
        }
      };

      const finish = () => {
        if (finished || this.destroyed) return;
        finished = true;
        if (this.loadSafetyTimeout != null) {
          window.clearTimeout(this.loadSafetyTimeout);
          this.loadSafetyTimeout = null;
        }
        this.onAllLoaded(firstVisit);
        attachRest();
      };

      if (!total) {
        finish();
        return;
      }

      for (const plane of gate) {
        this.attachSource(plane);
        void whenImageReady(plane.media).then(() => {
          if (finished || this.destroyed) return;
          this.readImageAspect(plane);
          loaded += 1;
          if (firstVisit) {
            gsap.to(this.loaderBar, {
              scaleY: loaded / total,
              duration: 0.3,
              ease: "power2.out",
              overwrite: "auto",
            });
          }
          if (loaded >= total) finish();
        });
      }

      this.loadSafetyTimeout = window.setTimeout(finish, LOAD_SAFETY_MS);
    };

    if (firstVisit) {
      this.loadTimeout = window.setTimeout(start, FIRST_LOAD_DELAY_MS);
    } else {
      // The loader only belongs to the first visit.
      this.loader.style.display = "none";
      start();
    }
  }

  private onAllLoaded(firstVisit: boolean) {
    if (firstVisit) {
      gsap.to(this.loader, {
        opacity: 0,
        duration: 1.5,
        ease: "power3.out",
        onComplete: () => {
          this.loader.style.display = "none";
        },
      });
    }

    // Let the freshly decoded planes paint before the intro starts.
    let frames = 3;
    const wait = () => {
      this.frameRequest = null;
      if (this.destroyed) return;
      frames -= 1;
      if (frames > 0) {
        this.frameRequest = requestAnimationFrame(wait);
        return;
      }
      void this.animateIn(firstVisit).then(() => this.afterIntro());
    };
    this.frameRequest = requestAnimationFrame(wait);
  }

  private animateIn(firstVisit: boolean): Promise<void> {
    if (this.reduceMotion) {
      this.showFinalState();
      return Promise.resolve();
    }
    return firstVisit ? this.animateInFirstLoad() : this.animateInLoaded();
  }

  private showFinalState() {
    this.stage.style.visibility = "visible";
    for (const plane of this.planes) {
      plane.uniforms.opacity = 1;
      plane.uniforms.zoom = REST_ZOOM;
      plane.uniforms.black = 0;
    }
    gsap.set(this.listEl, { opacity: 1, pointerEvents: "auto" });
    this.listItems.forEach((item, index) => {
      gsap.set(item, { opacity: index === 0 ? 1 : LIST_REST_OPACITY });
    });
    gsap.set(this.toggleList, { opacity: 1, pointerEvents: "auto" });
    gsap.set(this.toggleSlider, {
      opacity: LIST_REST_OPACITY,
      pointerEvents: "auto",
    });
    gsap.set(this.crosshair, { opacity: 1 });
    introPlayed = true;
  }

  private animateTextIntro(timeline: gsap.core.Timeline, at: number) {
    const perColumn = Math.max(1, Math.ceil(this.listItems.length / 2));
    timeline.to(
      this.listEl,
      { pointerEvents: "auto", opacity: 1, duration: 0.01 },
      at + 0.05 * perColumn,
    );
    this.listItems.forEach((item, index) => {
      timeline.fromTo(
        item,
        { y: 5, opacity: 0 },
        {
          y: 0,
          opacity: index === 0 ? 1 : LIST_REST_OPACITY,
          duration: 1.35,
          ease: "power2.out",
        },
        at + (index % perColumn) * 0.04,
      );
    });
  }

  private animateHeaderIntro(timeline: gsap.core.Timeline, at: number) {
    const start = at + 1.55;
    const from = {
      y: 5,
      opacity: 0,
      pointerEvents: "none",
    };
    timeline.fromTo(
      this.toggleList,
      from,
      {
        y: 0,
        opacity: 1,
        duration: 1.1,
        ease: "power2.out",
        pointerEvents: "auto",
      },
      start,
    );
    timeline.fromTo(
      this.toggleSlider,
      from,
      {
        y: 0,
        opacity: LIST_REST_OPACITY,
        duration: 1.1,
        ease: "power2.out",
        pointerEvents: "auto",
      },
      start,
    );
  }

  /** Returning visit: the strip simply fades and eases in. */
  private animateInLoaded(): Promise<void> {
    return new Promise((resolve) => {
      let completed = 0;
      const timeline = gsap.timeline();
      this.introTimeline = timeline;

      this.animateTextIntro(timeline, 0.75);
      this.animateHeaderIntro(timeline, 0);
      timeline.fromTo(
        this.crosshair,
        { opacity: 0 },
        { opacity: 1, duration: 2, ease: "power3.inOut" },
        0,
      );

      for (const plane of this.planes) {
        const rest = this.restPosition(plane.base);
        plane.scale.x = plane.realWidth;
        plane.scale.y = plane.realHeight;
        plane.position.x = rest.x;
        plane.position.y = rest.y;

        timeline.fromTo(
          plane.uniforms,
          { opacity: 0, zoom: 0.7 },
          { opacity: 1, zoom: REST_ZOOM, duration: 2, ease: "power3.inOut" },
          0,
        );
        timeline.to(
          plane.uniforms,
          { black: 0, duration: 0.1, ease: "power4.out" },
          0.1,
        );
        timeline.to(
          plane.position,
          {
            x: rest.x,
            y: rest.y,
            duration: 2,
            ease: "power3.inOut",
            onComplete: () => {
              completed += 1;
              if (completed === this.planes.length) resolve();
            },
          },
          0.1,
        );
      }

      this.stage.style.visibility = "visible";
    });
  }

  /**
   * First visit: the loader square splits into a row of tiny squares (one per
   * plane) that resolve into the images, then grow into the stacked strip.
   */
  private animateInFirstLoad(): Promise<void> {
    return new Promise((resolve) => {
      let completed = 0;
      const count = this.planes.length;
      const rowStart = -((count - 1) * LOADER_SPREAD_PX) / 2;
      const timeline = gsap.timeline();
      this.introTimeline = timeline;

      this.animateTextIntro(timeline, 2.75);
      this.animateHeaderIntro(timeline, 0.5);
      timeline.fromTo(
        this.crosshair,
        { opacity: 0 },
        { opacity: 1, duration: 2, ease: "power3.inOut" },
        5,
      );

      this.planes.forEach((plane, index) => {
        const rest = this.restPosition(plane.base);
        plane.scale.x = LOADER_SQUARE_PX;
        plane.scale.y = LOADER_SQUARE_PX;

        timeline.fromTo(
          plane.position,
          { x: 0, y: 0 },
          {
            x: rowStart + LOADER_SPREAD_PX * index,
            y: 0,
            duration: 1.75,
            ease: "power3.inOut",
          },
          0.5,
        );
        timeline.to(
          plane.uniforms,
          { black: 0, duration: 2, ease: "power3.inOut" },
          0.5,
        );
        timeline.to(
          plane.scale,
          {
            x: plane.realWidth,
            y: plane.realHeight,
            duration: 2.5,
            ease: "power3.inOut",
          },
          2,
        );
        timeline.to(
          plane.uniforms,
          { zoom: REST_ZOOM, duration: 2.5, ease: "power3.inOut" },
          2,
        );
        timeline.to(
          plane.position,
          {
            x: rest.x,
            y: rest.y,
            duration: 2.5,
            ease: "power3.inOut",
            onComplete: () => {
              completed += 1;
              if (completed === count) {
                introPlayed = true;
                resolve();
              }
            },
          },
          2,
        );
      });

      this.stage.style.visibility = "visible";
    });
  }

  private afterIntro() {
    if (this.destroyed) return;
    this.setLayoutBase();
    this.layoutReady = true;
    this.activePlane = this.planes[this.referenceIndex] ?? null;
    this.lastNearestIndex = this.activePlane
      ? this.listIndexForSlug(this.activePlane.slug)
      : -1;
    this.addControllers();
    if (this.resizePending) this.handleResize();
  }

  /* ── Frame loop ────────────────────────────────────────────────────────── */

  private tick = (_time: number, deltaTime: number) => {
    if (this.destroyed) return;
    const frames = clamp(deltaTime, 0, MAX_FRAME_MS) / FRAME_MS;

    if (this.controllersReady) {
      this.updateScroll(frames);
      if (!this.isTransition) this.applyLayout(this.scroll.offset);
    }

    const wasMoving = this.root.hasAttribute("data-moving");
    const settling =
      !this.controllersReady ||
      this.isTransition ||
      this.snapTween != null ||
      this.drag.active ||
      Math.abs(this.scroll.delta) >= STOP_THRESHOLD;

    this.root.toggleAttribute("data-moving", settling);

    const nearest = this.nearestPlane();
    if (this.controllersReady) this.updateTileOpacities(nearest);
    // Skip parallax/render when the strip is at rest — permanent ticker work
    // was the main idle CPU cost on /project. One extra frame when stopping
    // settles transforms / near-viewport attaches.
    if (settling || wasMoving) {
      this.updateParallax();
      this.render();
    }
    if (this.controllersReady) this.updateHover();
  };

  private updateParallax() {
    // Desktop normalises travel by the viewport width. On a phone the planes are
    // tall relative to the width, so that basis saturates within a fraction of a
    // frame and the slide never reads as parallax. Normalise by the screen's own
    // extent on each axis so the image drifts across the whole visible travel.
    const basisX = this.isMobile
      ? (this.viewport.width || 1) * MOBILE_PARALLAX_BASIS
      : this.viewport.width || 1;
    const basisY = this.isMobile
      ? (this.viewport.height || 1) * MOBILE_PARALLAX_BASIS
      : this.viewport.width || 1;
    for (const plane of this.planes) {
      plane.uniforms.parallaxY =
        clamp(plane.position.y / basisY, -1, 1) * PARALLAX_Y;
      plane.uniforms.parallaxX =
        clamp(plane.position.x / basisX, -1, 1) * PARALLAX_X;
    }
  }

  private render() {
    const { centerX, centerY, width, height } = this.viewport;
    const marginX = width * 0.25;
    const marginY = height * 0.25;

    for (const plane of this.planes) {
      const { rendered, uniforms } = plane;
      const planeWidth = plane.scale.x;
      const planeHeight = plane.scale.y;
      const left = centerX + plane.position.x - planeWidth / 2;
      const top = centerY - plane.position.y - planeHeight / 2;

      // Start the download a viewport before the plane appears. Copies that
      // stay off the strip never request their image.
      const preload =
        left < width * 2 &&
        left + planeWidth > -width &&
        top < height * 2 &&
        top + planeHeight > -height;
      if (preload) this.attachSource(plane);

      const visible =
        left < width + marginX &&
        left + planeWidth > -marginX &&
        top < height + marginY &&
        top + planeHeight > -marginY;
      if (visible !== rendered.visible) {
        rendered.visible = visible;
        plane.el.style.visibility = visible ? "" : "hidden";
      }
      if (!visible) continue;

      if (planeWidth !== rendered.width || planeHeight !== rendered.height) {
        rendered.width = planeWidth;
        rendered.height = planeHeight;
        plane.el.style.width = `${planeWidth}px`;
        plane.el.style.height = `${planeHeight}px`;
        this.updateMediaBox(plane);
      }

      const transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0)`;
      if (transform !== rendered.transform) {
        rendered.transform = transform;
        plane.el.style.transform = transform;
      }

      if (uniforms.opacity !== rendered.opacity) {
        rendered.opacity = uniforms.opacity;
        plane.el.style.opacity = String(uniforms.opacity);
      }

      if (uniforms.black !== rendered.black) {
        rendered.black = uniforms.black;
        plane.tint.style.opacity = String(uniforms.black);
      }

      // The image is shown at 1/zoom of its cover size and slid against the
      // plane's travel; the slide stops where the image edge meets the plane.
      const zoom = uniforms.zoom;
      const limitX = Math.max(0, (1 / zoom - plane.ratioX) / 2);
      const limitY = Math.max(0, (1 / zoom - plane.ratioY) / 2);
      const shiftX = clamp(-uniforms.parallaxX / zoom, -limitX, limitX);
      const shiftY = clamp(uniforms.parallaxY / zoom, -limitY, limitY);
      const media = `translate3d(${(shiftX * 100).toFixed(3)}%, ${(shiftY * 100).toFixed(3)}%, 0) scale(${(1 / zoom).toFixed(4)})`;
      if (media !== rendered.media) {
        rendered.media = media;
        plane.media.style.transform = media;
      }
    }
  }

  /* ── List ──────────────────────────────────────────────────────────────── */

  private listIndexForSlug(slug: string) {
    return this.listItems.findIndex((item) => item.dataset.slug === slug);
  }

  /** Fade list rows by their loop distance from the centred project. */
  private updateTileOpacities(nearest: Plane | null) {
    if (!nearest || !this.isVertical) return;
    const count = this.listItems.length;
    if (!count) return;
    const active = this.listIndexForSlug(nearest.slug);
    if (active === -1 || active === this.lastNearestIndex) return;
    this.lastNearestIndex = active;

    this.listItems.forEach((item, index) => {
      if (item.dataset.isHovered === "true") return;
      const distance = Math.abs(index - active);
      const loopDistance = Math.min(distance, count - distance);
      const opacity =
        0.15 + 0.8 * Math.pow(1 - Math.min(loopDistance / 4, 1), 3);
      gsap.to(item, {
        opacity,
        duration: this.reduceMotion ? 0 : 1,
        ease: "power3.out",
        overwrite: "auto",
      });
    });
  }

  private forceUpdateOpacities() {
    this.lastNearestIndex = -1;
    this.updateTileOpacities(this.nearestPlane());
  }

  private onItemClick = (event: MouseEvent) => {
    event.preventDefault();
    if (!this.enabled || !this.controllersReady) return;
    const slug = (event.currentTarget as HTMLElement).dataset.slug;
    if (!slug) return;
    const target = this.closestPlaneForSlug(slug);
    if (!target) return;

    // Keyboard activation on the already-centred project opens it, so the
    // directory is fully operable without a pointer.
    if (event.detail === 0 && this.activePlane?.slug === slug) {
      this.open(slug);
      return;
    }

    const nearest = this.nearestPlane();
    const distance = nearest
      ? Math.hypot(
          nearest.position.x - target.position.x,
          nearest.position.y - target.position.y,
        )
      : 0;
    this.snapTo(target, {
      duration: clamp(distance / 450, 1, 1.5),
      ease: this.scrollToProjectEase,
    });
  };

  private onItemEnter = (event: MouseEvent) => {
    const item = event.currentTarget as HTMLElement;
    item.dataset.isHovered = "true";
    gsap.to(item, {
      opacity: LIST_HOVER_OPACITY,
      duration: 0.5,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  private onItemLeave = (event: MouseEvent) => {
    const item = event.currentTarget as HTMLElement;
    item.dataset.isHovered = "false";
    this.forceUpdateOpacities();
  };

  /* ── Scroll controller ─────────────────────────────────────────────────── */

  private updateScroll(frames: number) {
    if (this.isTransition) {
      this.scroll.delta = 0;
      return;
    }
    const decay =
      this.isMobile ? DELTA_DECAY_MOBILE : DELTA_DECAY;
    this.scroll.offset += this.scroll.delta * frames;
    this.scroll.delta *= Math.pow(decay, frames);
    if (Math.abs(this.scroll.delta) < STOP_THRESHOLD) this.scroll.delta = 0;
  }

  private killSnap() {
    if (this.snapTween) {
      this.snapTween.kill();
      this.snapTween = null;
    }
    this.isNavigating = false;
  }

  private clearScheduledSnap() {
    if (this.scrollTimeout != null) {
      window.clearTimeout(this.scrollTimeout);
      this.scrollTimeout = null;
    }
  }

  /** After input goes quiet, settle on the project a quarter-screen ahead. */
  private scheduleSnap(delay: number) {
    this.clearScheduledSnap();
    this.scrollTimeout = window.setTimeout(() => {
      this.scrollTimeout = null;
      if (this.isTransition || this.destroyed || !this.enabled) return;

      const forward = this.scroll.delta > 0;
      const lookAhead = this.isVertical
        ? (forward ? -0.25 : 0.25) * this.viewport.height
        : (forward ? 0.25 : -0.25) * this.viewport.width;

      let target: Plane | null = null;
      let best = Infinity;
      for (const plane of this.planes) {
        const distance = Math.abs(
          (this.isVertical ? plane.position.y : plane.position.x) - lookAhead,
        );
        if (distance < best) {
          best = distance;
          target = plane;
        }
      }
      this.snapTo(target);
    }, delay);
  }

  private snapTo(
    plane: Plane | null,
    {
      duration = SNAP_DURATION_S,
      ease = SNAP_EASE,
    }: { duration?: number; ease?: string | gsap.EaseFunction } = {},
  ) {
    if (!plane || this.isTransition || this.layoutCycle <= 0) return;
    this.killSnap();
    this.clearScheduledSnap();
    this.scroll.delta = 0;

    const offset = this.offsetToCenter(plane, this.scroll.offset);
    this.isNavigating = true;
    this.snapTween = gsap.to(this.scroll, {
      offset,
      duration: this.reduceMotion ? 0 : duration,
      ease,
      onComplete: () => {
        this.snapTween = null;
        this.isNavigating = false;
        this.activePlane = plane;
      },
    });
  }

  private onWheel = (event: WheelEvent) => {
    if (!this.enabled || this.isTransition || event.ctrlKey) return;
    const delta =
      !this.isVertical && Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY;
    this.killSnap();
    this.scroll.delta += delta * WHEEL_MULTIPLIER;
    this.activePlane = null;
    this.scheduleSnap(SCROLL_SNAP_DELAY_MS);
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled || event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === "Enter") {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("a, button, input, textarea, select")
      ) {
        return;
      }
      if (this.activePlane) this.open(this.activePlane.slug);
      return;
    }

    if (this.isTransition || this.isNavigating) return;
    const vertical = this.isVertical;
    const keys = vertical
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
    if (!this.planes.length || !keys.includes(event.key)) return;
    event.preventDefault();

    const nearest = this.nearestPlane();
    if (!nearest) return;
    const ordered = [...this.planes].sort((a, b) =>
      vertical ? b.position.y - a.position.y : a.position.x - b.position.x,
    );
    const index = ordered.indexOf(nearest);
    if (index === -1) return;
    const next =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? ordered[index + 1]
        : ordered[index - 1];
    if (next) this.snapTo(next);
  };

  private startDrag(clientX: number, clientY: number) {
    this.drag.active = true;
    this.drag.startTime = Date.now();
    this.drag.lastX = clientX;
    this.drag.lastY = clientY;
    this.drag.totalDistance = 0;
    this.clearScheduledSnap();
  }

  private isClick() {
    return (
      this.drag.totalDistance <= MOVE_THRESHOLD_PX &&
      Date.now() - this.drag.startTime < CLICK_MAX_MS
    );
  }

  private isInsideGallery(target: EventTarget | null) {
    return target instanceof Node && this.root.contains(target);
  }

  private onMouseDown = (event: MouseEvent) => {
    if (!this.enabled || this.isTransition || event.button !== 0) return;
    if (!this.isInsideGallery(event.target)) return;
    this.startDrag(event.clientX, event.clientY);
  };

  private onMouseMove = (event: MouseEvent) => {
    this.pointer.x = event.clientX;
    this.pointer.y = event.clientY;
    const target = event.target as Element | null;
    this.pointer.blocked =
      !this.isInsideGallery(target) || Boolean(target?.closest("a, button"));

    if (!this.drag.active || this.isTransition || !this.enabled) return;
    const dx = event.clientX - this.drag.lastX;
    const dy = event.clientY - this.drag.lastY;
    this.drag.totalDistance += Math.hypot(dx, dy);
    this.drag.lastX = event.clientX;
    this.drag.lastY = event.clientY;
    if (this.drag.totalDistance <= MOVE_THRESHOLD_PX) return;
    this.killSnap();
    this.scroll.delta -= (this.isVertical ? dy : dx) * DRAG_MULTIPLIER;
    this.activePlane = null;
  };

  private onMouseUp = () => {
    if (!this.drag.active) return;
    this.drag.active = false;
    if (!this.isClick()) this.scheduleSnap(DRAG_SNAP_DELAY_MS);
  };

  private onTouchStart = (event: TouchEvent) => {
    if (!this.enabled || event.touches.length !== 1) return;
    if (!this.isInsideGallery(event.target)) return;
    const touch = event.touches[0];
    this.startDrag(touch.clientX, touch.clientY);
  };

  private onTouchMove = (event: TouchEvent) => {
    if (!this.drag.active || this.isTransition || !this.enabled) return;
    event.preventDefault();
    const touch = event.touches[0];
    const dx = touch.clientX - this.drag.lastX;
    const dy = touch.clientY - this.drag.lastY;
    this.drag.totalDistance += Math.hypot(dx, dy);
    this.drag.lastX = touch.clientX;
    this.drag.lastY = touch.clientY;
    this.killSnap();
    this.scroll.delta -= (this.isVertical ? dy : dx) * TOUCH_MULTIPLIER;
    this.activePlane = null;
  };

  private onTouchEnd = () => {
    this.drag.active = false;
  };

  /* ── Pointer: hover + open ─────────────────────────────────────────────── */

  private onClick = (event: MouseEvent) => {
    if (!this.enabled || this.isTransition) return;
    const target = event.target as Element | null;
    if (!this.isInsideGallery(target) || target?.closest("a, button")) return;
    if (!this.isClick()) return;

    const hit = this.planeAt(event.clientX, event.clientY);
    if (!hit) return;
    if (this.isMobile || this.activePlane === hit) {
      this.open(hit.slug);
      return;
    }
    this.snapTo(hit);
  };

  private updateHover() {
    const hit =
      this.pointer.blocked || !this.enabled
        ? null
        : this.planeAt(this.pointer.x, this.pointer.y);

    if (hit) {
      const isActive = this.activePlane === hit;
      if (isActive !== this.isHoveringActive) {
        this.isHoveringActive = isActive;
        if (isActive) this.animateCrosshairIn();
        else this.animateCrosshairOut();
      }
      this.setCursor("pointer");
      return;
    }

    if (this.isHoveringActive) {
      this.isHoveringActive = false;
      this.animateCrosshairOut();
    }
    this.setCursor("");
  }

  private setCursor(cursor: string) {
    if (this.cursor === cursor) return;
    this.cursor = cursor;
    this.root.style.cursor = cursor;
  }

  private animateCrosshairIn() {
    const duration = this.reduceMotion ? 0 : 0.8;
    gsap.to(this.crosshairBox, {
      width: 20,
      height: 20,
      rotate: 90,
      duration,
      ease: "power3.out",
      overwrite: "auto",
    });
    gsap.to(this.crosshairFill, {
      clipPath: "inset(0%)",
      duration: this.reduceMotion ? 0 : 0.75,
      delay: this.reduceMotion ? 0 : 0.05,
      ease: "power3.out",
      overwrite: "auto",
    });
    gsap.fromTo(
      this.crosshairText,
      { y: "100%" },
      { y: "0%", duration, ease: "power3.out", overwrite: "auto" },
    );
  }

  private animateCrosshairOut() {
    const duration = this.reduceMotion ? 0 : 0.8;
    gsap.to(this.crosshairBox, {
      width: 10,
      height: 10,
      rotate: 0,
      duration,
      ease: "power3.out",
      overwrite: "auto",
    });
    gsap.to(this.crosshairFill, {
      clipPath: "inset(100%)",
      duration: this.reduceMotion ? 0 : 0.75,
      delay: this.reduceMotion ? 0 : 0.05,
      ease: "power3.out",
      overwrite: "auto",
    });
    gsap.to(this.crosshairText, {
      y: "-100%",
      duration,
      ease: "power3.out",
      overwrite: "auto",
      onComplete: () => {
        gsap.set(this.crosshairText, { y: "100%" });
      },
    });
  }

  private open(slug: string) {
    if (!this.enabled) return;
    this.setEnabled(false);
    this.killSnap();
    this.setCursor("");
    this.onOpen(slug);
  }

  /* ── List ⇄ slider ─────────────────────────────────────────────────────── */

  private onListToggle = () => this.toggleLayout(true);

  private onSliderToggle = () => this.toggleLayout(false);

  private setLayoutAttribute() {
    const layout = this.isVertical ? "list" : "slider";
    this.root.dataset.layout = layout;
    this.toggleList.setAttribute("aria-pressed", String(this.isVertical));
    this.toggleSlider.setAttribute("aria-pressed", String(!this.isVertical));
  }

  private toggleLayout(toVertical: boolean) {
    if (
      this.isTransition ||
      !this.layoutReady ||
      !this.enabled ||
      this.isVertical === toVertical
    ) {
      return;
    }
    this.isTransition = true;
    this.toggleList.style.pointerEvents = "none";
    this.toggleSlider.style.pointerEvents = "none";

    const labelDuration = this.reduceMotion ? 0 : 1;
    gsap.to(this.toggleList, {
      duration: labelDuration,
      opacity: toVertical ? 1 : LIST_REST_OPACITY,
      ease: "power3.out",
    });
    gsap.to(this.toggleSlider, {
      duration: labelDuration,
      opacity: toVertical ? LIST_REST_OPACITY : 1,
      ease: "power3.out",
    });

    this.animateTransition(this.nearestPlane());
  }

  private animateTransition(nearest: Plane | null) {
    this.initSizes();
    const fromVertical = this.isVertical;
    const toVertical = !fromVertical;
    const instant = this.reduceMotion;

    gsap.to(this.listEl, {
      duration: instant ? 0 : fromVertical ? 1 : 2,
      opacity: fromVertical ? 0 : 1,
      delay: instant || fromVertical ? 0 : 0.75,
      onStart: () => {
        this.listEl.style.pointerEvents = fromVertical ? "none" : "auto";
      },
    });

    const nearestIndex = nearest ? this.planes.indexOf(nearest) : -1;
    if (nearestIndex === -1) {
      this.endTransition();
      return;
    }

    // Re-seat the loop so the centred plane stays on the centre slot.
    const count = this.planes.length;
    const shift = nearestIndex - this.referenceIndex;
    const reordered = this.planes.map(
      (_, index) => this.planes[(index + shift + count) % count],
    );
    const targets = reordered.map((_, index) =>
      this.restPosition(
        this.basePositionFor(index, toVertical, reordered),
        toVertical,
      ),
    );
    const multiplier = toVertical ? 1 : 2;
    const half = Math.floor(count / 2);

    this.killSnap();
    this.clearScheduledSnap();

    const timeline = gsap.timeline({
      defaults: { duration: instant ? 0 : 1.5, ease: "power3.inOut" },
      onComplete: () => {
        this.transitionTimeline = null;
        this.planes = reordered;
        this.isVertical = toVertical;
        this.setLayoutAttribute();
        this.endTransition();
      },
    });

    reordered.forEach((plane, index) => {
      const fromCenter = Math.abs(index - this.referenceIndex);
      const at = instant
        ? 0
        : 0.06 * (half - Math.min(fromCenter, count - fromCenter));
      timeline.to(
        plane.position,
        { x: targets[index].x, y: targets[index].y },
        at,
      );
      timeline.to(
        plane.scale,
        {
          x: plane.realWidth * multiplier,
          y: plane.realHeight * multiplier,
        },
        at,
      );
    });

    this.transitionTimeline = timeline;
  }

  private endTransition() {
    this.setLayoutBase();
    this.killSnap();
    this.clearScheduledSnap();
    this.scroll.offset = 0;
    this.scroll.delta = 0;
    this.applyLayout(0);
    this.lastNearestIndex = -1;
    this.toggleList.style.pointerEvents = "auto";
    this.toggleSlider.style.pointerEvents = "auto";
    this.isTransition = false;
    if (this.resizePending) this.handleResize();
  }

  /* ── Resize ────────────────────────────────────────────────────────────── */

  private onResize = () => {
    this.measureViewport();
    if (!this.layoutReady || this.isTransition) {
      this.resizePending = true;
      return;
    }
    this.handleResize();
  };

  private handleResize() {
    this.resizePending = false;
    const nearest = this.nearestPlane();
    this.initSizes();

    const copies = this.requiredCopies();
    if (copies !== this.copies) {
      this.rebuild(copies, nearest?.slug ?? null);
      return;
    }

    const multiplier = this.isVertical ? 1 : 2;
    for (const plane of this.planes) {
      const size = this.sizes[plane.format];
      plane.realWidth = size.width;
      plane.realHeight = size.height;
      plane.scale.x = size.width * multiplier;
      plane.scale.y = size.height * multiplier;
      this.updateMediaBox(plane);
    }
    this.setLayoutBase();

    this.killSnap();
    this.clearScheduledSnap();
    this.scroll.delta = 0;
    this.scroll.offset = nearest ? this.offsetToCenterBase(nearest) : 0;
    this.applyLayout(this.scroll.offset);
    this.lastNearestIndex = -1;
  }

  /** The loop needs a different number of repeats at this viewport size. */
  private rebuild(copies: number, centerSlug: string | null) {
    const hadActive = this.activePlane != null;
    this.killSnap();
    this.clearScheduledSnap();
    this.removePlanes();

    this.copies = copies;
    this.buildPlanes();

    const multiplier = this.isVertical ? 1 : 2;
    for (const plane of this.planes) {
      plane.uniforms.opacity = 1;
      plane.uniforms.zoom = REST_ZOOM;
      plane.uniforms.black = 0;
      plane.scale.x = plane.realWidth * multiplier;
      plane.scale.y = plane.realHeight * multiplier;
      void whenImageReady(plane.media).then(() => {
        if (!this.destroyed) this.readImageAspect(plane);
      });
    }
    this.setLayoutBase();
    this.applyLayout(0);

    const center = centerSlug ? this.closestPlaneForSlug(centerSlug) : null;
    this.scroll.delta = 0;
    this.scroll.offset = center ? this.offsetToCenterBase(center) : 0;
    this.applyLayout(this.scroll.offset);
    this.activePlane = hadActive
      ? (center ?? this.planes[this.referenceIndex] ?? null)
      : null;
    this.lastNearestIndex = -1;
  }

  /* ── Listeners ─────────────────────────────────────────────────────────── */

  private addControllers() {
    if (this.controllersReady) return;
    this.controllersReady = true;

    document.addEventListener("mousedown", this.onMouseDown);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("mouseup", this.onMouseUp);
    document.addEventListener("click", this.onClick);
    window.addEventListener("wheel", this.onWheel, { passive: true });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("touchstart", this.onTouchStart, { passive: true });
    window.addEventListener("touchmove", this.onTouchMove, { passive: false });
    window.addEventListener("touchend", this.onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", this.onTouchEnd, { passive: true });

    for (const item of this.listItems) {
      item.addEventListener("click", this.onItemClick);
      item.addEventListener("mouseenter", this.onItemEnter);
      item.addEventListener("mouseleave", this.onItemLeave);
    }
  }

  private removeControllers() {
    if (!this.controllersReady) return;
    this.controllersReady = false;

    document.removeEventListener("mousedown", this.onMouseDown);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("mouseup", this.onMouseUp);
    document.removeEventListener("click", this.onClick);
    window.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("touchstart", this.onTouchStart);
    window.removeEventListener("touchmove", this.onTouchMove);
    window.removeEventListener("touchend", this.onTouchEnd);
    window.removeEventListener("touchcancel", this.onTouchEnd);

    for (const item of this.listItems) {
      item.removeEventListener("click", this.onItemClick);
      item.removeEventListener("mouseenter", this.onItemEnter);
      item.removeEventListener("mouseleave", this.onItemLeave);
    }
  }
}
