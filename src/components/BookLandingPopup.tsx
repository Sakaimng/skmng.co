"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";

import { LightboxCloseButton } from "@/components/LightboxCloseButton";
import { useLocale } from "@/components/LocaleProvider";
import {
  BOOK_COVER_PATH,
  BOOK_COVER_SIZE,
  FORCE_BOOK_POPUP_OPEN,
  markBookPopupSeen,
} from "@/lib/bookPopup";
import { LIGHTBOX_OUTRO_S, playLightboxOutro } from "@/lib/lightboxOutro";
import { profile } from "@/lib/site";

type BookLandingPopupProps = {
  onClose: () => void;
};

/**
 * Landing promo for the photobook — opens after the home gallery intro settles.
 */
export function BookLandingPopup({ onClose }: BookLandingPopupProps) {
  const { messages } = useLocale();
  const titleId = useId();
  const descId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const copy = messages.bookPopup;
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const requestClose = useCallback(async () => {
    // Style-edit lock — ignore dismiss while FORCE_BOOK_POPUP_OPEN is on.
    if (FORCE_BOOK_POPUP_OPEN) return;
    if (closingRef.current) return;
    closingRef.current = true;

    const root = rootRef.current;
    const panel = panelRef.current;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion || !root) {
      await playLightboxOutro(root, { closeButton: closeRef.current });
      onClose();
      return;
    }

    closeRef.current?.classList.add("is-leaving");
    root.dataset.lightboxLeaving = "1";
    root.classList.add("is-leaving");
    root.style.pointerEvents = "none";

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const safety = window.setTimeout(
        finish,
        Math.ceil(LIGHTBOX_OUTRO_S * 1000) + 180,
      );
      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onComplete: () => {
          window.clearTimeout(safety);
          finish();
        },
      });
      if (panel) {
        tl.to(
          panel,
          {
            autoAlpha: 0,
            y: 14,
            filter: "blur(8px)",
            duration: LIGHTBOX_OUTRO_S,
          },
          0,
        );
      }
      tl.to(root, { autoAlpha: 0, duration: LIGHTBOX_OUTRO_S * 0.9 }, 0.04);
    });

    onClose();
  }, [onClose]);

  useEffect(() => {
    markBookPopupSeen();
    document.documentElement.dataset.bookPopupOpen = "1";
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const root = rootRef.current;
    const panel = panelRef.current;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let tween: gsap.core.Tween | null = null;
    if (root && panel) {
      if (reduceMotion || FORCE_BOOK_POPUP_OPEN) {
        gsap.set(root, { autoAlpha: 1 });
        gsap.set(panel, { autoAlpha: 1, y: 0, filter: "none" });
      } else {
        gsap.set(root, { autoAlpha: 0 });
        gsap.set(panel, {
          autoAlpha: 0,
          y: 18,
          filter: "blur(10px)",
          willChange: "filter, opacity, transform",
        });
        gsap.to(root, { autoAlpha: 1, duration: 0.35, ease: "power2.out" });
        tween = gsap.to(panel, {
          autoAlpha: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.55,
          ease: "power2.out",
          clearProps: "filter,willChange",
        });
      }
    }

    closeRef.current?.focus({ preventScroll: true });

    return () => {
      tween?.kill();
      document.body.style.overflow = prevOverflow;
      delete document.documentElement.dataset.bookPopupOpen;
    };
  }, [mounted]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      void requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      ref={rootRef}
      className="book-popup"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button
        type="button"
        className="book-popup__backdrop"
        aria-label={messages.a11y.closeBookPopup}
        onClick={() => {
          void requestClose();
        }}
      />
      <LightboxCloseButton
        ref={closeRef}
        className="book-popup__close"
        onClick={() => {
          void requestClose();
        }}
      />
      <div ref={panelRef} className="book-popup__panel">
        <div className="book-popup__cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BOOK_COVER_PATH}
            alt=""
            width={BOOK_COVER_SIZE.width}
            height={BOOK_COVER_SIZE.height}
            decoding="async"
            fetchPriority="high"
            draggable={false}
          />
        </div>

        <div className="book-popup__copy">
          <p className="book-popup__eyebrow">{copy.eyebrow}</p>
          <h2 id={titleId} className="book-popup__title">
            {copy.title}
          </h2>
          <p id={descId} className="book-popup__body">
            {copy.body}
          </p>
          <div className="book-popup__actions">
            <a
              className="book-popup__cta"
              href={profile.book}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={messages.a11y.openBook}
            >
              {copy.cta}
            </a>
            <button
              type="button"
              className="book-popup__dismiss"
              onClick={() => {
                void requestClose();
              }}
            >
              {copy.dismiss}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
