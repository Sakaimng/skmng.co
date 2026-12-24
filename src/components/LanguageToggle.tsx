"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import { useLocale } from "@/components/LocaleProvider";
import { usePageTransition } from "@/components/PageTransitionProvider";
import {
  LANGUAGE_MENU_CLOSE_EVENT,
  type LanguageMenuCloseDetail,
} from "@/lib/languageMenu";
import {
  getRouteLocaleFromPathname,
  localizePath,
  switchRouteLocalePath,
} from "@/lib/i18n/routing";
import { LOCALES, type Locale } from "@/lib/locale";

const LOCALE_LABEL: Record<Locale, string> = {
  en: "EN",
  ja: "JP",
  "zh-Hant": "繁",
  ko: "KR",
  fr: "FR",
};

const LOCALE_NAME: Record<Locale, string> = {
  en: "English",
  ja: "日本語",
  "zh-Hant": "繁體中文",
  ko: "한국어",
  fr: "Français",
};

const TAP_QUERY = "(max-width: 767px), (hover: none)";
const MOBILE_QUERY = "(max-width: 767px)";
const MENU_BLUR =
  "blur(var(--glass-blur-thick, 40px)) saturate(var(--glass-saturate, 1.45))";
const CLOSE_MS = 220;

type MenuPhase = "closed" | "opening" | "open" | "closing";

function usesTapMenu() {
  return typeof window !== "undefined" && window.matchMedia(TAP_QUERY).matches;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LanguageToggle({
  className = "",
  hidden = false,
  placement = "down",
}: {
  className?: string;
  hidden?: boolean;
  placement?: "down" | "up";
}) {
  const { locale, messages, setLocale } = useLocale();
  const { navigate } = usePageTransition();
  const [phase, setPhase] = useState<MenuPhase>("closed");
  const [mobile, setMobile] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const shown = phase !== "closed";

  const openMenu = () => {
    setPhase((current) => {
      if (current === "open" || current === "opening") return current;
      return prefersReducedMotion() ? "open" : "opening";
    });
  };

  const closeMenu = () => {
    setPhase((current) => (current === "closed" || current === "closing" ? current : "closing"));
  };

  const dismissMenu = () => {
    setPhase("closed");
  };

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (phase !== "opening") return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setPhase("open"));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "closing") return;
    const timeout = window.setTimeout(
      () => setPhase("closed"),
      prefersReducedMotion() ? 0 : CLOSE_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [phase]);

  useEffect(() => {
    const onCloseRequest = (event: Event) => {
      const detail = (event as CustomEvent<LanguageMenuCloseDetail>).detail;
      if (detail?.immediate) dismissMenu();
      else closeMenu();
    };
    window.addEventListener(LANGUAGE_MENU_CLOSE_EVENT, onCloseRequest);
    return () => window.removeEventListener(LANGUAGE_MENU_CLOSE_EVENT, onCloseRequest);
  }, []);

  useEffect(() => {
    if (!shown) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      // Dock bar owns the handoff — openMenu dismisses lang immediately so
      // the rise/blur outro cannot fight the sheet open animation.
      if (
        target instanceof Element &&
        target.closest(".mobile-nav-dock__bar, .mobile-nav-dock__veil")
      ) {
        return;
      }
      closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      triggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [shown]);

  const choose = (next: Locale) => {
    const pathname =
      typeof window !== "undefined" ? window.location.pathname : "/";
    const routeLocale = getRouteLocaleFromPathname(pathname);

    if (next === "ja") {
      const target = switchRouteLocalePath(pathname, "ja");
      setLocale("ja");
      closeMenu();
      if (routeLocale !== "ja" || target !== pathname) {
        navigate(target);
        return;
      }
      triggerRef.current?.focus();
      return;
    }

    if (next === "en") {
      const target = switchRouteLocalePath(pathname, "en");
      setLocale("en");
      closeMenu();
      if (routeLocale === "ja") {
        navigate(target);
        return;
      }
      triggerRef.current?.focus();
      return;
    }

    // zh-Hant / ko / fr remain client-side overlays on English URLs.
    if (routeLocale === "ja") {
      const target = localizePath(pathname, "en");
      setLocale(next);
      closeMenu();
      navigate(target);
      return;
    }

    setLocale(next);
    closeMenu();
    triggerRef.current?.focus();
  };

  const focusOption = (index: number) => {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>(".language-menu__option");
    if (!buttons?.length) return;
    buttons[(index + buttons.length) % buttons.length]?.focus();
  };

  const list = (
    <ul
      ref={listRef}
      id={listId}
      className="language-menu__list"
      role="listbox"
      aria-label={messages.a11y.language}
      hidden={!shown}
      style={
        mobile
          ? { backdropFilter: MENU_BLUR, WebkitBackdropFilter: MENU_BLUR }
          : undefined
      }
    >
      {LOCALES.map((code, index) => (
        <li key={code} className="language-menu__mask">
          <span className="language-menu__rise" style={{ "--i": index } as CSSProperties}>
            <button
              type="button"
              className="language-menu__option"
              role="option"
              aria-selected={code === locale}
              onClick={() => choose(code)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                focusOption(index + (event.key === "ArrowDown" ? 1 : -1));
              }}
            >
              {LOCALE_NAME[code]}
            </button>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      ref={rootRef}
      className={`language-menu leading-none transition-opacity duration-300 ${hidden ? "opacity-0" : "opacity-100"} ${className}`}
      data-phase={phase}
      data-placement={placement}
      onPointerEnter={() => {
        if (!usesTapMenu()) openMenu();
      }}
      onPointerLeave={() => {
        if (!usesTapMenu()) closeMenu();
      }}
      onBlurCapture={(event) => {
        if (usesTapMenu()) return;
        const next = event.relatedTarget;
        if (next instanceof Node && rootRef.current?.contains(next)) return;
        // Safari does not focus a button on mouse down, so the focused toggle
        // blurs with no related element while the pointer is still pressing an
        // option. That is a click, not focus leaving by keyboard. Closing here
        // slid the options away before mouse up and the click missed.
        if (next === null && rootRef.current?.matches(":hover")) return;
        closeMenu();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="language-menu__trigger language-toggle site-chrome-text pointer-events-auto inline-flex cursor-auto items-center font-semibold uppercase leading-none tracking-[0.14em]"
        aria-label={messages.a11y.chooseLanguage}
        aria-haspopup="listbox"
        aria-expanded={phase === "opening" || phase === "open"}
        aria-controls={listId}
        onClick={() => {
          if (!usesTapMenu()) return;
          if (phase === "open" || phase === "opening") closeMenu();
          else openMenu();
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          openMenu();
          requestAnimationFrame(() => focusOption(LOCALES.indexOf(locale)));
        }}
      >
        <span className="inline-grid">
          {LOCALES.map((code) => (
            <span
              key={code}
              className={`col-start-1 row-start-1 ${code === locale ? "" : "invisible"}`}
              aria-hidden={code !== locale}
            >
              {LOCALE_LABEL[code]}
            </span>
          ))}
        </span>
      </button>
      {list}
    </div>
  );
}
