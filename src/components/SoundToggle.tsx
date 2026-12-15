"use client";

import { useCallback, useSyncExternalStore } from "react";

import { useLocale } from "@/components/LocaleProvider";
import {
  SOUND_CHANGED_EVENT,
  isSoundPreferredOn,
  subscribeSoundPreference,
  toggleSoundPreferred,
} from "@/lib/backgroundAudio";

function subscribe(onChange: () => void) {
  const unsub = subscribeSoundPreference(onChange);
  window.addEventListener(SOUND_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    unsub();
    window.removeEventListener(SOUND_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Bottom-right switch for the optional background soundtrack (next to LIGHT/DARK). */
export function SoundToggle({ className = "" }: { className?: string }) {
  const { messages } = useLocale();
  const soundOn = useSyncExternalStore(
    subscribe,
    isSoundPreferredOn,
    () => false,
  );

  const toggle = useCallback(() => {
    toggleSoundPreferred();
  }, []);

  return (
    <button
      type="button"
      className={`sound-toggle site-chrome-text pointer-events-auto inline-flex cursor-auto items-center gap-2 font-semibold uppercase leading-none tracking-[0.14em] ${className}`.trim()}
      onClick={toggle}
      aria-label={soundOn ? messages.a11y.turnSoundOff : messages.a11y.turnSoundOn}
      aria-pressed={soundOn}
    >
      <span className="sound-toggle-dot-slot" aria-hidden>
        <span className="sound-toggle-dot-slide">
          <span className="sound-toggle-dot" />
        </span>
      </span>
      <span className="sound-toggle-label" suppressHydrationWarning>
        <span className="sound-toggle-label__full">
          {soundOn ? messages.chrome.soundOn : messages.chrome.soundOff}
        </span>
        <span className="sound-toggle-label__short" aria-hidden>
          {soundOn ? messages.chrome.soundOnShort : messages.chrome.soundOffShort}
        </span>
      </span>
      <span
        className={`sound-toggle-wave${soundOn ? " is-on" : ""}`}
        aria-hidden
      >
        <span />
        <span />
        <span />
        <span />
      </span>
    </button>
  );
}
