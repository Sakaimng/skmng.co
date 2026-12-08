import { gsap } from "gsap";

/** Shared dismiss timing — matches archive / project lightbox fade. */
export const LIGHTBOX_OUTRO_S = 0.28;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type LightboxOutroOptions = {
  closeButton?: HTMLElement | null;
  /** Extra nodes faded with the root (e.g. book panel). */
  chrome?: Array<HTMLElement | null | undefined>;
};

/**
 * Fade a lightbox / overlay out, then resolve so the caller can unmount.
 * Marks the CLOSE label as leaving so its exit animation stays in sync.
 */
export function playLightboxOutro(
  root: HTMLElement | null | undefined,
  options: LightboxOutroOptions = {},
): Promise<void> {
  const { closeButton, chrome = [] } = options;
  closeButton?.classList.add("is-leaving");

  if (!root) return Promise.resolve();
  if (root.dataset.lightboxLeaving === "1") return Promise.resolve();
  root.dataset.lightboxLeaving = "1";
  root.classList.add("is-leaving");
  root.style.pointerEvents = "none";

  const targets = [
    root,
    ...chrome.filter((node): node is HTMLElement => Boolean(node)),
  ];

  if (prefersReducedMotion()) {
    gsap.set(targets, { autoAlpha: 0 });
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const dur = LIGHTBOX_OUTRO_S;
    const safety = window.setTimeout(finish, Math.ceil(dur * 1000) + 160);
    gsap.to(targets, {
      autoAlpha: 0,
      duration: dur,
      ease: "power2.inOut",
      onComplete: () => {
        window.clearTimeout(safety);
        finish();
      },
    });
  });
}
