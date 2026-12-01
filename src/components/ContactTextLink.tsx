"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";

export function ContactTextLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    const link = linkRef.current;
    if (!link) return;
    gsap.killTweensOf(link);
    gsap.set(link, { clearProps: "opacity,transform" });
    link.querySelectorAll<HTMLElement>("*").forEach((el) => {
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "opacity,transform" });
    });
  }, []);

  return (
    <a
      ref={linkRef}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="contact-link inline cursor-pointer leading-[inherit]"
    >
      <span className="inline leading-[inherit]">{children}</span>
    </a>
  );
}
