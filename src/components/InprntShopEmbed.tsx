"use client";

import { useEffect, useRef, useState } from "react";

import { useLocale } from "@/components/LocaleProvider";
import { inprntShop } from "@/lib/inprnt";

type InprntShopApi = {
  mount: (node: HTMLElement, config?: unknown) => unknown;
  unmount: (node: HTMLElement) => void;
};

type ShopMountNode = HTMLDivElement & {
  __ipw?: unknown;
};

declare global {
  interface Window {
    INPRNTShop?: InprntShopApi;
    __inprntShop?: boolean;
  }
}

/**
 * Mounts INPRNT’s shop into a container on this page only.
 *
 * shop.js runs once (`window.__inprntShop`) and exposes `INPRNTShop.mount` /
 * `unmount` for containers added after load — required for App Router
 * client-side navigations to `/shop` and back.
 */
export function InprntShopEmbed() {
  const mountRef = useRef<ShopMountNode>(null);
  const { messages } = useLocale();
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const node = mountRef.current;
    if (!node) return;

    let cancelled = false;
    let scriptEl: HTMLScriptElement | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const shopPresent = () =>
      Boolean(node.__ipw || node.querySelector(".ipw, .ipw-grid, .ipw-msg"));

    const mountShop = () => {
      if (cancelled) return;
      // First paint: shop.js `boot()` may already have bound this node.
      if (!node.__ipw) {
        window.INPRNTShop?.mount(node);
      }
      if (shopPresent()) {
        setPhase("ready");
        return;
      }
      // Products fetch is async — poll briefly for the widget root.
      timers.push(
        setTimeout(() => {
          if (!cancelled && shopPresent()) setPhase("ready");
        }, 1200),
      );
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          if (shopPresent()) setPhase("ready");
          else setPhase("error");
        }, 10000),
      );
    };

    const onScriptError = () => {
      if (!cancelled) setPhase("error");
    };

    if (window.INPRNTShop) {
      mountShop();
    } else {
      scriptEl = document.getElementById(
        inprntShop.scriptElementId,
      ) as HTMLScriptElement | null;

      if (!scriptEl) {
        scriptEl = document.createElement("script");
        scriptEl.id = inprntShop.scriptElementId;
        scriptEl.src = inprntShop.scriptSrc;
        scriptEl.async = true;
        document.body.appendChild(scriptEl);
      }

      scriptEl.addEventListener("load", mountShop);
      scriptEl.addEventListener("error", onScriptError);
      // Script already finished loading before this effect (cached / prior visit).
      if (window.INPRNTShop) mountShop();
    }

    return () => {
      cancelled = true;
      for (const id of timers) clearTimeout(id);
      scriptEl?.removeEventListener("load", mountShop);
      scriptEl?.removeEventListener("error", onScriptError);
      window.INPRNTShop?.unmount(node);
    };
  }, []);

  return (
    <div className="shop-embed-shell">
      <div
        ref={mountRef}
        className="shop-embed"
        data-inprnt-shop={inprntShop.publicKey}
        data-cart="bar"
        aria-busy={phase === "loading"}
      />
      {phase === "loading" ? (
        <p className="shop-embed-status" role="status">
          {messages.chrome.loading}
        </p>
      ) : null}
      {phase === "error" ? (
        <p className="shop-embed-status" role="status">
          {messages.shop.embedUnavailable}
        </p>
      ) : null}
    </div>
  );
}
