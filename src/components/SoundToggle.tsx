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

  const fullLabel = soundOn ? messages.chrome.soundOn : messages.chrome.soundOff;
  const shortLabel = soundOn
    ? messages.chrome.soundOnShort
    : messages.chrome.soundOffShort;

  return (
    <button
      type="button"
      className={`sound-toggle site-chrome-text pointer-events-auto inline-flex cursor-auto items-center gap-2 font-normal uppercase leading-none tracking-[0.14em] ${className}`.trim()}
      onClick={toggle}
      aria-label={soundOn ? messages.a11y.turnSoundOff : messages.a11y.turnSoundOn}
      aria-pressed={soundOn}
    >
      <span className="sound-toggle-dot-slot" aria-hidden>
        <span className="sound-toggle-dot-slide">
          <span className="sound-toggle-dot" />
        </span>
      </span>
      {/*
        One label node — desktop shows data-full via ::before, mobile dock swaps
        to data-short. Avoids two ON/OFF strings in the layout at once.
      */}
      <span
        className="sound-toggle-label"
        data-full={fullLabel}
        data-short={shortLabel}
        suppressHydrationWarning
      />
      <span
        className={`sound-toggle-wave${soundOn ? " is-on" : ""}`}
        aria-hidden
      >
        <span />
        <span />
        <span />
        <span />
      </span>
      {/* Mobile dock mark: five columns of five dots, bottom row lit. */}
      <span
        className={`sound-toggle-grid${soundOn ? " is-on" : ""}`}
        aria-hidden
      >
        {Array.from({ length: 25 }, (_, index) => (
          <span key={index} />
        ))}
      </span>
    </button>
  );
}
