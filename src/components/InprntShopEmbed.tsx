"use client";

import { useEffect, useRef } from "react";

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

  useEffect(() => {
    const node = mountRef.current;
    if (!node) return;

    let cancelled = false;
    let scriptEl: HTMLScriptElement | null = null;

    const mountShop = () => {
      if (cancelled) return;
      // First paint: shop.js `boot()` may already have bound this node.
      if (node.__ipw) return;
      window.INPRNTShop?.mount(node);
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
      // Script already finished loading before this effect (cached / prior visit).
      if (window.INPRNTShop) mountShop();
    }

    return () => {
      cancelled = true;
      scriptEl?.removeEventListener("load", mountShop);
      window.INPRNTShop?.unmount(node);
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="shop-embed"
      data-inprnt-shop={inprntShop.publicKey}
      // Inherit site type colour; INPRNT maps these via font/color: inherit.
      data-cart="bar"
    />
  );
}
