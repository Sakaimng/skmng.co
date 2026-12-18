"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import {
  handleSoundVisibilityChange,
  initBackgroundAudioFromStorage,
  syncBackgroundAudioPlayback,
} from "@/lib/backgroundAudio";

/**
 * Mounts once in the root layout so soundtrack state survives client-side
 * route changes. Does not create or fetch the audio element until the visitor
 * opts in (or a saved ON preference is unlocked by a gesture).
 *
 * The audio element is a document-level singleton — we do not dispose it on
 * React effect cleanup (Strict Mode remounts would cut playback mid-route).
 *
 * Soft-nav on mobile (especially iOS) can pause the element while preference
 * stays ON; pathname sync resumes without requiring another tap.
 */
export function BackgroundAudioProvider() {
  const pathname = usePathname();

  useEffect(() => {
    initBackgroundAudioFromStorage();
    document.addEventListener("visibilitychange", handleSoundVisibilityChange);
    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleSoundVisibilityChange,
      );
    };
  }, []);

  useEffect(() => {
    // After soft-nav settles, heal interruptions from scroll-lock / WebKit.
    const id = window.setTimeout(() => {
      syncBackgroundAudioPlayback();
    }, 120);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return null;
}
