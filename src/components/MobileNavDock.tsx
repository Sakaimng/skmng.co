"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import Link from "next/link";

import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { MobileDockSketch } from "@/components/MobileDockSketch";
import { usePageTransition } from "@/components/PageTransitionProvider";
import { SoundToggle } from "@/components/SoundToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { syncBackgroundAudioPlayback } from "@/lib/backgroundAudio";
import { closeLanguageMenus } from "@/lib/languageMenu";
import { NAV_ITEMS, getActiveNavItem } from "@/lib/nav";
import { localizeHref, stripLocalePrefix } from "@/lib/localePath";
import { profile } from "@/lib/site";

type MobileNavDockProps = {
  currentPath: string;
  interactive: boolean;
  hidden?: boolean;
  /** True during the post-preloader landing reveal. */
  playIntro?: boolean;
};

type MenuPhase = "closed" | "opening" | "open" | "closing";

const PANEL_MS = 640;
/** 50ms hold (type blurs out first) + 320ms fold — see `[data-phase="closing"]` CSS. */
const PANEL_CLOSE_MS = 370;
/** Longest intro keyframe chain in mobile-nav.css, plus a little slack. */
const INTRO_MS = 2800;

function isModifiedClick(event: ReactMouseEvent) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function setBackgroundInert(inert: boolean) {
  const shell = document.querySelector("[data-page-shell]");
  if (!shell) return;
  Array.from(shell.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    if (child.classList.contains("mobile-nav-dock")) return;
    if (inert) child.setAttribute("inert", "");
    else child.removeAttribute("inert");
  });
}

function lockBodyScroll() {
  const scrollY = window.scrollY;
  const body = document.body;
  body.dataset.mobileNavScrollY = String(scrollY);
  body.style.position = "fixed";
  body.style.top = `-${scrollY}px`;
  body.style.left = "0";
  body.style.right = "0";
  body.style.width = "100%";
  document.documentElement.dataset.mobileNavOpen = "1";
  setBackgroundInert(true);
}

function unlockBodyScroll() {
  const body = document.body;
  const scrollY = Number(body.dataset.mobileNavScrollY || "0");
  delete body.dataset.mobileNavScrollY;
  body.style.position = "";
  body.style.top = "";
  body.style.left = "";
  body.style.right = "";
  body.style.width = "";
  delete document.documentElement.dataset.mobileNavOpen;
  setBackgroundInert(false);
  window.scrollTo(0, scrollY);
}

export function MobileNavDock({
  currentPath,
  interactive,
  hidden = false,
  playIntro = false,
}: MobileNavDockProps) {
  const { navigate, prefetch } = usePageTransition();
  const { locale, messages } = useLocale();
  const path = stripLocalePrefix(currentPath);
  const menuId = useId();
  const titleId = useId();
  const [phase, setPhase] = useState<MenuPhase>("closed");
  const openerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latched locally: the desktop nav reveal clears `playIntro` before the
  // dock intro has finished.
  const [introPlaying, setIntroPlaying] = useState(playIntro && !hidden);
  const [introRequested, setIntroRequested] = useState(playIntro);
  if (playIntro !== introRequested) {
    setIntroRequested(playIntro);
    if (playIntro && !hidden) setIntroPlaying(true);
  }
  if ((hidden || phase !== "closed") && introPlaying) setIntroPlaying(false);

  useEffect(() => {
    if (!introPlaying) return;
    const timeout = window.setTimeout(() => setIntroPlaying(false), INTRO_MS);
    return () => window.clearTimeout(timeout);
  }, [introPlaying]);

  const endIntro = useCallback(() => setIntroPlaying(false), []);

  const isExpanded = phase === "opening" || phase === "open";
  const isVisible = phase !== "closed";
  const activeItem = getActiveNavItem(path);
  const pageFit = activeItem ? activeItem.key : "home";
  // Home has no page to indicate, so the button reads "Menu" there.
  const pageLabel = activeItem ? messages.nav[activeItem.key] : messages.mobileNav.menu;
  const [indicator, setIndicator] = useState({ label: pageLabel, fit: pageFit });
  const [indicatorLeaving, setIndicatorLeaving] = useState<{
    label: string;
    fit: string;
  } | null>(null);
  const [indicatorEntered, setIndicatorEntered] = useState(true);
  const indicatorRef = useRef(indicator);
  useLayoutEffect(() => {
    indicatorRef.current = indicator;
  }, [indicator]);
  const reduceMotion = prefersReducedMotion();

  // Route changes slide the old page name up out of the pill and the new one
  // up into it, the same motion as the Close swap.
  if (indicator.label !== pageLabel || indicator.fit !== pageFit) {
    const next = { label: pageLabel, fit: pageFit };
    if (reduceMotion) {
      setIndicator(next);
    } else {
      setIndicatorLeaving(indicator);
      setIndicator(next);
      setIndicatorEntered(false);
    }
  }

  useEffect(() => {
    if (indicatorEntered) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setIndicatorEntered(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [indicatorEntered, indicator.label]);

  useEffect(() => {
    if (!indicatorLeaving) return;
    const timeout = window.setTimeout(() => setIndicatorLeaving(null), 520);
    return () => window.clearTimeout(timeout);
  }, [indicatorLeaving]);

  // Desktop specular highlight on the dock bar — CSS vars only, no React state.
  useEffect(() => {
    const bar = openerRef.current;
    if (!bar) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches || reduceMotion) return;

    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = bar.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
        const y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
        bar.style.setProperty("--glass-specular-x", `${x}%`);
        bar.style.setProperty("--glass-specular-y", `${y}%`);
      });
    };

    bar.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      bar.removeEventListener("pointermove", onMove);
    };
  }, [reduceMotion, hidden]);

  const finishClose = useCallback(() => {
    setPhase("closed");
    unlockBodyScroll();
    openerRef.current?.focus({ preventScroll: true });
  }, []);

  const closeMenu = useCallback(() => {
    if (phase === "closed" || phase === "closing") return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeLanguageMenus({ immediate: true });

    if (prefersReducedMotion()) {
      finishClose();
      return;
    }

    setPhase("closing");
    closeTimerRef.current = setTimeout(finishClose, PANEL_CLOSE_MS);
  }, [finishClose, phase]);

  const openMenu = useCallback(() => {
    if (!interactive || phase === "opening" || phase === "open") return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    // Drop the lang sheet instantly so its blur/rise outro cannot fight the
    // dock open (outside-click used to start that outro on pointerdown).
    closeLanguageMenus({ immediate: true });
    lockBodyScroll();
    setPhase(prefersReducedMotion() ? "open" : "opening");
    prefetch("/");
    for (const item of NAV_ITEMS) prefetch(item.href);
  }, [interactive, phase, prefetch]);

  const toggleMenu = useCallback(() => {
    if (isExpanded) closeMenu();
    else openMenu();
  }, [closeMenu, isExpanded, openMenu]);

  useEffect(() => {
    const onPopState = () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setPhase("closed");
      if (document.documentElement.dataset.mobileNavOpen === "1") {
        unlockBodyScroll();
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (document.documentElement.dataset.mobileNavOpen === "1") {
        unlockBodyScroll();
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (phase !== "opening") return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setPhase("open"));
    });
    // Safety: never leave the sheet mid-enter if rAF is cancelled by remount.
    const safety = window.setTimeout(() => setPhase("open"), 50);
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
      window.clearTimeout(safety);
    };
  }, [phase]);

  useLayoutEffect(() => {
    if (!isVisible || !panelRef.current) return;
    const sheet = panelRef.current;
    const anchor = sheet.parentElement;
    if (!anchor) return;

    const syncHeight = () => {
      anchor.style.setProperty(
        "--dock-sheet-height",
        `${sheet.offsetHeight}px`,
      );
    };

    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(sheet);
    return () => {
      observer.disconnect();
      anchor.style.removeProperty("--dock-sheet-height");
    };
  }, [isVisible, phase, messages.mobileNav.menu]);

  useEffect(() => {
    if (!isExpanded) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;

      const focusables = [
        ...panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
        openerRef.current,
        themeRef.current?.querySelector<HTMLElement>("button") ?? null,
      ].filter(Boolean) as HTMLElement[];
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeMenu, isExpanded]);

  const goTo = useCallback(
    (href: string, event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (!interactive) {
        event.preventDefault();
        return;
      }
      if (isModifiedClick(event) || event.button !== 0) return;
      event.preventDefault();
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setPhase("closed");
      unlockBodyScroll();
      navigate(href);
      // Body scroll-lock (position:fixed) can pause <audio> on iOS; heal ASAP.
      requestAnimationFrame(() => syncBackgroundAudioPlayback());
    },
    [interactive, navigate],
  );

  if (hidden) return null;

  const menuLinks = [
    { href: "/", label: messages.mobileNav.home, index: "00" },
    ...NAV_ITEMS.map((item) => ({
      href: item.href,
      label: messages.nav[item.key],
      index: item.index,
    })),
  ] as const;

  return (
    <div
      className="mobile-nav-dock md:hidden"
      data-phase={phase}
      data-intro={introPlaying ? "1" : undefined}
      onPointerDownCapture={introPlaying ? endIntro : undefined}
      onKeyDownCapture={introPlaying ? endIntro : undefined}
      onClickCapture={introPlaying ? endIntro : undefined}
      style={{ "--panel-ms": `${PANEL_MS}ms` } as CSSProperties}
    >
      {isVisible ? (
        <button
          type="button"
          className="mobile-nav-dock__veil"
          aria-label={messages.a11y.closeMenu}
          tabIndex={-1}
          onClick={closeMenu}
        />
      ) : null}

      <div
        className={`mobile-nav-dock__anchor ${interactive ? "pointer-events-auto" : "pointer-events-none opacity-0"}`}
      >
        {isVisible ? (
          <>
            {/* Must stay outside any clip-path ancestor or backdrop-filter is dropped.
                Inline filter uses the shared Liquid Glass tokens (build may strip CSS backdrop-filter). */}
            <div
              className="mobile-nav-dock__glass"
              data-phase={phase}
              aria-hidden
              style={{
                backdropFilter: "blur(var(--mobile-dock-glass-blur)) saturate(var(--mobile-dock-glass-saturate))",
                WebkitBackdropFilter:
                  "blur(var(--mobile-dock-glass-blur)) saturate(var(--mobile-dock-glass-saturate))",
              }}
            />
            <div
              ref={panelRef}
              id={menuId}
              className="mobile-nav-dock__sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-phase={phase}
            >
              <div className="mobile-nav-dock__content">
                <p id={titleId} className="mobile-nav-dock__label mobile-nav-dock__mask">
                  <span className="mobile-nav-dock__rise" style={{ "--i": 0 } as CSSProperties}>
                    {messages.mobileNav.menu}
                  </span>
                </p>

                <nav aria-label={messages.a11y.mobileNav}>
                  <ul className="mobile-nav-dock__links">
                    {menuLinks.map((item, index) => {
                      const isCurrent =
                        item.href === "/"
                          ? path === "/"
                          : path === item.href ||
                            path.startsWith(`${item.href}/`);
                      return (
                        <li
                          key={item.href}
                          className="mobile-nav-dock__mask"
                          style={{ "--i": index + 1 } as CSSProperties}
                        >
                          <span className="mobile-nav-dock__rise">
                            <Link
                              href={localizeHref(item.href, locale)}
                              className="mobile-nav-dock__link"
                              aria-current={isCurrent ? "page" : undefined}
                              onClick={(event) =>
                                goTo(localizeHref(item.href, locale), event)
                              }
                            >
                              {item.label}
                            </Link>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </nav>

                <p
                  className="mobile-nav-dock__social-label mobile-nav-dock__mask"
                  style={{ "--i": menuLinks.length + 1 } as CSSProperties}
                >
                  <span className="mobile-nav-dock__rise">
                    {messages.mobileNav.book}
                  </span>
                </p>

                <ul className="mobile-nav-dock__socials">
                  <li
                    className="mobile-nav-dock__mask"
                    style={{ "--i": menuLinks.length + 2 } as CSSProperties}
                  >
                    <span className="mobile-nav-dock__rise">
                      <a
                        href={profile.book}
                        className="mobile-nav-dock__social"
                        target="_blank"
                        rel="noreferrer"
                        aria-label={messages.a11y.openBook}
                      >
                        {messages.info.bookTitle}
                      </a>
                    </span>
                  </li>
                </ul>

                <p
                  className="mobile-nav-dock__social-label mobile-nav-dock__mask"
                  style={{ "--i": menuLinks.length + 3 } as CSSProperties}
                >
                  <span className="mobile-nav-dock__rise">
                    {messages.mobileNav.social}
                  </span>
                </p>

                <ul className="mobile-nav-dock__socials">
                  <li
                    className="mobile-nav-dock__mask"
                    style={{ "--i": menuLinks.length + 4 } as CSSProperties}
                  >
                    <span className="mobile-nav-dock__rise">
                      <a
                        href={profile.threads}
                        className="mobile-nav-dock__social"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Threads
                      </a>
                    </span>
                  </li>
                  <li
                    className="mobile-nav-dock__mask"
                    style={{ "--i": menuLinks.length + 5 } as CSSProperties}
                  >
                    <span className="mobile-nav-dock__rise">
                      <a
                        href={`mailto:${profile.email}`}
                        className="mobile-nav-dock__social"
                      >
                        {profile.email}
                      </a>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </>
        ) : null}

        {introPlaying && !reduceMotion ? (
          <>
            <div className="mobile-dock-sketch__wash" aria-hidden />
            <MobileDockSketch />
          </>
        ) : null}

        <button
          ref={openerRef}
          type="button"
          className={`mobile-nav-dock__bar glass-specular${isExpanded ? " is-active" : ""}`}
          aria-expanded={isExpanded}
          aria-controls={menuId}
          aria-label={
            isExpanded
              ? `${messages.mobileNav.close}. ${messages.a11y.closeMenu}`
              : `${messages.mobileNav.menu}. ${messages.a11y.openMenu}`
          }
          disabled={!interactive}
          onClick={toggleMenu}
        >
          {introPlaying && !reduceMotion ? (
            // Draft label shown inside the sketched outline until the fill
            // sweeps over it.
            <span className="mobile-nav-dock__bar-draft" aria-hidden>
              <span className="mobile-nav-dock__bar-word">{indicator.label}</span>
            </span>
          ) : null}
          <span
            className="mobile-nav-dock__bar-pill"
            aria-hidden
            style={{ color: "var(--background)" }}
          >
            {indicatorLeaving ? (
              <span
                key={`${indicatorLeaving.fit}:${indicatorLeaving.label}`}
                className="mobile-nav-dock__bar-word mobile-nav-dock__bar-word--leave"
                data-fit={indicatorLeaving.fit}
                style={{ color: "var(--background)", WebkitTextFillColor: "var(--background)" }}
              >
                {indicatorLeaving.label}
              </span>
            ) : null}
            <span
              key={`${indicator.fit}:${indicator.label}`}
              className={`mobile-nav-dock__bar-word mobile-nav-dock__bar-word--rest${
                indicatorLeaving && !indicatorEntered
                  ? " mobile-nav-dock__bar-word--from-below"
                  : ""
              }`}
              data-fit={indicator.fit}
              style={{ color: "var(--background)", WebkitTextFillColor: "var(--background)" }}
            >
              {indicator.label}
            </span>
            <span
              className="mobile-nav-dock__bar-word mobile-nav-dock__bar-word--active"
              data-fit="close"
              style={{ color: "var(--background)", WebkitTextFillColor: "var(--background)" }}
            >
              {messages.mobileNav.close}
            </span>
          </span>
        </button>
        {/* Siblings of the bar button (buttons can't nest): language + sound on
            the left (EN · SOUND · MENU), light / dark alone on the right. */}
        <div className="mobile-nav-dock__langbar">
          <LanguageToggle className="mobile-nav-dock__lang-toggle" placement="up" />
          <SoundToggle />
        </div>
        <div ref={themeRef} className="mobile-nav-dock__theme">
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
