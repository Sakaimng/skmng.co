/** Longest the page cover waits for images. Slower images stay hidden and
 *  play their own reveal once they are ready. */
const COVER_MAX_WAIT_MS = 4000;
/** Some browsers can stall decode() on an already loaded image. */
const DECODE_MAX_WAIT_MS = 1500;
/** Lets the page cover mostly clear before the first image moves. */
const COVER_CLEAR_MS = 220;
const FRAME_STAGGER_MS = 160;
const FRAME_REVEAL_MS = 1300;
const FRAME_SETTLE_MS = 1700;
const THUMB_STAGGER_MS = 45;
const THUMB_STAGGER_MAX_MS = 700;
const THUMB_REVEAL_MS = 800;
const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Swap to the JPEG sibling once. Returns true when a retry was started. */
export function applyImageFallback(img: HTMLImageElement) {
  const fallback = img.dataset.fallbackSrc;
  if (!fallback || img.dataset.fallback === "1") return false;
  img.dataset.fallback = "1";
  img.src = fallback;
  return true;
}

/** Resolves true once the image is loaded and decoded, false if it failed. */
export function whenImageReady(img: HTMLImageElement): Promise<boolean> {
  return new Promise((resolve) => {
    const cleanup = () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      if (typeof img.decode !== "function") {
        resolve(true);
        return;
      }
      // The bytes are in; a rejected or stalled decode still has usable pixels.
      const timer = window.setTimeout(() => resolve(true), DECODE_MAX_WAIT_MS);
      const done = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      img.decode().then(done, done);
    };
    const onError = () => {
      if (applyImageFallback(img)) return;
      // React's handler may already have switched to the fallback.
      if (!img.complete) return;
      cleanup();
      resolve(false);
    };
    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);
    if (img.complete) {
      if (img.naturalWidth > 0) onLoad();
      else if (img.loading !== "lazy") onError();
    }
  });
}

type Item = {
  /** Element observed and unhidden. */
  host: HTMLElement;
  img: HTMLImageElement;
  kind: "frame" | "thumb";
  ready: Promise<boolean>;
  loaded: boolean | null;
  inView: boolean;
  shown: boolean;
};

function inViewport(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

function nextFrames(count: number) {
  return new Promise<void>((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(count);
  });
}

/**
 * Holds every series image back until it has loaded and decoded, then plays
 * the landing reveal for the images in view. Images further down reveal the
 * same way as they scroll in. Returns a cleanup function.
 */
export function startProjectCaseIntro({
  root,
  onReady,
}: {
  root: HTMLElement;
  onReady: () => void;
}) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animations = new Set<Animation>();
  let cancelled = false;
  let started = false;
  let timer = 0;
  let observer: IntersectionObserver | null = null;

  const collect = (selector: string, kind: Item["kind"]): Item[] =>
    Array.from(root.querySelectorAll<HTMLElement>(selector)).flatMap((host) => {
      const img = host.querySelector("img");
      if (!img) return [];
      const item: Item = {
        host,
        img,
        kind,
        ready: Promise.resolve(false),
        loaded: null,
        inView: false,
        shown: false,
      };
      return [item];
    });

  const frames = collect("[data-case-frame]", "frame");
  const thumbs = collect(".project-case__thumb", "thumb");
  const items = [...frames, ...thumbs];
  const byHost = new Map<Element, Item>(items.map((item) => [item.host, item]));
  const railFrame = root.querySelector<HTMLElement>(".project-case__rail-frame");

  const gate = items.filter((item) => inViewport(item.host));
  if (!gate.some((item) => item.kind === "frame") && frames[0]) gate.unshift(frames[0]);
  for (const item of gate) item.img.loading = "eager";

  const play = (el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const animation = el.animate(keyframes, { fill: "backwards", easing: EASE_OUT, ...options });
    animations.add(animation);
    animation.onfinish = () => animations.delete(animation);
    return animation;
  };

  const show = (item: Item, delay: number) => {
    if (item.shown || cancelled) return;
    item.shown = true;
    observer?.unobserve(item.host);
    delete item.host.dataset.reveal;
    if (reduceMotion || !item.loaded) return;

    if (item.kind === "thumb") {
      play(
        item.host,
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: THUMB_REVEAL_MS, delay },
      );
      return;
    }

    // Unmask from the bottom up while the photo settles inside the frame.
    const mask = item.img.parentElement ?? item.host;
    item.host.dataset.reveal = "playing";
    const unmask = play(
      mask,
      [{ clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)" }],
      { duration: FRAME_REVEAL_MS, delay, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    unmask.addEventListener("finish", () => delete item.host.dataset.reveal);
    play(
      item.img,
      [
        { transform: "translateY(8%) scale(1.18)", opacity: 0.4 },
        { transform: "translateY(0%) scale(1)", opacity: 1 },
      ],
      { duration: FRAME_SETTLE_MS, delay },
    );
  };

  const revealBatch = (batch: Item[], lead: number) => {
    let f = 0;
    let t = 0;
    for (const item of batch) {
      if (item.shown || item.loaded === null || !item.inView) continue;
      if (item.kind === "frame") show(item, lead + f++ * FRAME_STAGGER_MS);
      else show(item, lead + 200 + Math.min(t++ * THUMB_STAGGER_MS, THUMB_STAGGER_MAX_MS));
    }
  };

  if (!reduceMotion) {
    for (const item of items) item.host.dataset.reveal = "pending";
    if (railFrame) railFrame.dataset.reveal = "pending";
  }

  const tracked = reduceMotion ? gate : items;
  for (const item of tracked) {
    item.ready = whenImageReady(item.img).then((ok) => {
      item.loaded = ok;
      if (started) revealBatch([item], 0);
      return ok;
    });
  }

  const begin = async () => {
    if (cancelled || started) return;
    window.clearTimeout(timer);
    started = true;
    onReady();
    if (reduceMotion) return;

    // Give freshly decoded images a moment to reach the compositor.
    await nextFrames(2);
    if (cancelled) return;

    for (const item of items) item.inView = inViewport(item.host);
    revealBatch(items, COVER_CLEAR_MS);
    // Thumbnails outside the viewport join the rail as soon as they load.
    for (const item of thumbs) item.inView = true;
    revealBatch(thumbs, COVER_CLEAR_MS);

    if (railFrame) {
      delete railFrame.dataset.reveal;
      play(railFrame, [{ opacity: 0 }, { opacity: 1 }], {
        duration: THUMB_REVEAL_MS,
        delay: COVER_CLEAR_MS + 500,
      });
    }

    observer = new IntersectionObserver(
      (entries) => {
        const batch: Item[] = [];
        for (const entry of entries) {
          const item = byHost.get(entry.target);
          if (!item) continue;
          item.inView = entry.isIntersecting;
          if (item.inView) batch.push(item);
        }
        revealBatch(batch, 0);
      },
      { rootMargin: "0px 0px -4% 0px" },
    );
    for (const item of frames) if (!item.shown) observer.observe(item.host);
  };

  timer = window.setTimeout(() => void begin(), COVER_MAX_WAIT_MS);
  void Promise.all(gate.map((item) => item.ready)).then(() => begin());

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    observer?.disconnect();
    for (const animation of animations) animation.cancel();
    for (const item of items) delete item.host.dataset.reveal;
    if (railFrame) delete railFrame.dataset.reveal;
  };
}
