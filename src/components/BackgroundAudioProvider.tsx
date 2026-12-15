"use client";

import { useEffect } from "react";

import {
  handleSoundVisibilityChange,
  initBackgroundAudioFromStorage,
} from "@/lib/backgroundAudio";

/**
 * Mounts once in the root layout so soundtrack state survives client-side
 * route changes. Does not create or fetch the audio element until the visitor
 * opts in (or a saved ON preference is unlocked by a gesture).
 *
 * The audio element is a document-level singleton — we do not dispose it on
 * React effect cleanup (Strict Mode remounts would cut playback mid-route).
 */
export function BackgroundAudioProvider() {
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

  return null;
}
