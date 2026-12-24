"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useSyncExternalStore } from "react";

import { isProjectDetailPath } from "@/lib/i18n/routing";
import { COVER_IMAGE_QUALITY } from "@/lib/imageQuality";
import {
  clearWorkEntryCover,
  getWorkEntryCoverSnapshot,
  subscribeWorkEntryCover,
} from "@/lib/workNavEvents";

/**
 * Fixed cover that can survive directory → project route changes.
 * Suppressed on project detail pages — a full-bleed thumb there reads as a flash
 * over the case study (solid overlay handles the handoff instead).
 */
export function WorkEntryBridge() {
  const pathname = usePathname() ?? "/";
  const onProjectDetail = isProjectDetailPath(pathname);
  const coverUrl = useSyncExternalStore(
    subscribeWorkEntryCover,
    getWorkEntryCoverSnapshot,
    () => null,
  );

  useLayoutEffect(() => {
    if (onProjectDetail && coverUrl) clearWorkEntryCover();
  }, [coverUrl, onProjectDetail]);

  if (onProjectDetail || !coverUrl) return null;

  return (
    <div
      className="work-entry-bridge pointer-events-none fixed inset-0 z-[14]"
      aria-hidden
    >
      <Image
        src={coverUrl}
        alt=""
        fill
        quality={COVER_IMAGE_QUALITY}
        sizes="100vw"
        loading="eager"
        draggable={false}
        decoding="sync"
        fetchPriority="high"
        className="object-cover object-center"
      />
    </div>
  );
}
