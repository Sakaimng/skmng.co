import { safeLocalStorage } from "@/lib/safeStorage";

export const SOUND_STORAGE_KEY = "skmng-sound";
export const SOUND_CHANGED_EVENT = "skmng:sound-changed";

export type SoundPreference = "on" | "off";

/** Modest background level — never full volume. */
export const SOUND_MAX_VOLUME = 0.55;
const FADE_IN_MS = 1750;
const FADE_OUT_MS = 1600;
const HIDE_FADE_MS = 220;
/** Ignore brief visibility flickers (soft-nav / iOS chrome) before pausing. */
const VISIBILITY_HIDE_DELAY_MS = 360;
/** Resume after an unexpected pause (iOS soft-nav, body scroll-lock, etc.). */
const UNEXPECTED_PAUSE_RESUME_MS = 80;

const AUDIO_SOURCES: ReadonlyArray<{ src: string; type: string }> = [
  { src: "/audio/hommage-loop.webm", type: "audio/webm; codecs=opus" },
  { src: "/audio/hommage-loop.mp3", type: "audio/mpeg" },
  { src: "/audio/hommage-loop.m4a", type: "audio/mp4" },
];

type Listener = () => void;

let preferredOn = false;
let audioEl: HTMLAudioElement | null = null;
let audioHost: HTMLElement | null = null;
let fadeRaf: number | null = null;
let fadeToken = 0;
let pausedForHidden = false;
/** True only while we intentionally pause (toggle off / real tab hide). */
let intentionalPause = false;
let unlockCleanups: Array<() => void> = [];
let visibilityHideTimer: ReturnType<typeof setTimeout> | null = null;
let unexpectedPauseTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SOUND_CHANGED_EVENT));
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fadeDuration(ms: number): number {
  return prefersReducedMotion() ? 0 : ms;
}

function cancelFade() {
  fadeToken += 1;
  if (fadeRaf != null) {
    cancelAnimationFrame(fadeRaf);
    fadeRaf = null;
  }
}

function clearUnexpectedPauseTimer() {
  if (unexpectedPauseTimer != null) {
    clearTimeout(unexpectedPauseTimer);
    unexpectedPauseTimer = null;
  }
}

function clearVisibilityHideTimer() {
  if (visibilityHideTimer != null) {
    clearTimeout(visibilityHideTimer);
    visibilityHideTimer = null;
  }
}

function persistPreference(on: boolean) {
  preferredOn = on;
  try {
    safeLocalStorage.setItem(SOUND_STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* ignore quota / private mode */
  }
  notify();
}

export function getStoredSoundPreference(): SoundPreference | null {
  try {
    const value = safeLocalStorage.getItem(SOUND_STORAGE_KEY);
    return value === "on" || value === "off" ? value : null;
  } catch {
    return null;
  }
}

export function isSoundPreferredOn(): boolean {
  return preferredOn;
}

export function subscribeSoundPreference(onChange: Listener): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function pickSource(audio: HTMLAudioElement): { src: string; type: string } {
  for (const candidate of AUDIO_SOURCES) {
    const canPlay = audio.canPlayType(candidate.type);
    if (canPlay === "probably" || canPlay === "maybe") {
      return candidate;
    }
  }
  return AUDIO_SOURCES[0]!;
}

function onAudioPause() {
  // Toggle-off / tab-hide set intentionalPause. Everything else (iOS soft-nav,
  // body position:fixed scroll lock, WebKit media interruptions) should resume.
  if (intentionalPause || pausedForHidden || !preferredOn) return;
  clearUnexpectedPauseTimer();
  unexpectedPauseTimer = setTimeout(() => {
    unexpectedPauseTimer = null;
    if (!preferredOn || intentionalPause || pausedForHidden) return;
    if (!audioEl || !audioEl.paused) return;
    void fadeInAndPlay();
  }, UNEXPECTED_PAUSE_RESUME_MS);
}

/** Create the element only when sound is first requested (lazy download). */
function ensureAudio(): HTMLAudioElement {
  if (audioEl) return audioEl;

  const audio = document.createElement("audio");
  audio.preload = "none";
  audio.loop = true;
  audio.controls = false;
  audio.setAttribute("playsinline", "");
  audio.setAttribute("webkit-playsinline", "");
  audio.setAttribute("aria-hidden", "true");
  audio.volume = 0;

  const chosen = pickSource(audio);
  // Prefer <source> cascade when canPlayType is inconclusive; otherwise pin
  // the best match so Chromium takes WebM/Opus and skips the larger MP3/M4A.
  if (audio.canPlayType(chosen.type) === "probably") {
    audio.src = chosen.src;
  } else {
    for (const candidate of AUDIO_SOURCES) {
      const source = document.createElement("source");
      source.src = candidate.src;
      source.type = candidate.type;
      audio.appendChild(source);
    }
  }

  // Host under <html>, not <body> — mobile menu scroll-lock sets body to
  // position:fixed, which can interrupt media on iOS when the element lives
  // under body.
  audioHost = document.createElement("div");
  audioHost.setAttribute("data-background-audio-host", "");
  audioHost.style.cssText =
    "position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;";
  audio.style.display = "none";
  audioHost.appendChild(audio);
  document.documentElement.appendChild(audioHost);

  audio.addEventListener("pause", onAudioPause);
  audioEl = audio;
  return audio;
}

function tweenVolume(
  audio: HTMLAudioElement,
  to: number,
  durationMs: number,
): Promise<void> {
  cancelFade();
  const token = fadeToken;
  const from = audio.volume;
  const duration = fadeDuration(durationMs);

  if (duration <= 0 || Math.abs(from - to) < 0.001) {
    audio.volume = to;
    return Promise.resolve();
  }

  const start = performance.now();

  return new Promise((resolve) => {
    const step = (now: number) => {
      if (token !== fadeToken) {
        resolve();
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      // Smoothstep ease — softer than linear for background music.
      const eased = t * t * (3 - 2 * t);
      audio.volume = from + (to - from) * eased;
      if (t < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = null;
        audio.volume = to;
        resolve();
      }
    };
    fadeRaf = requestAnimationFrame(step);
  });
}

async function fadeInAndPlay(): Promise<void> {
  const audio = ensureAudio();
  pausedForHidden = false;
  intentionalPause = false;
  clearUnexpectedPauseTimer();
  try {
    if (audio.paused) {
      // Resume from the same timeline — do not reset currentTime.
      if (audio.volume < 0.01) audio.volume = 0;
      await audio.play();
    }
    if (audio.volume < SOUND_MAX_VOLUME - 0.01) {
      await tweenVolume(audio, SOUND_MAX_VOLUME, FADE_IN_MS);
    }
  } catch {
    /* Autoplay / gesture failures leave preference intact for the next gesture. */
  }
}

async function fadeOutAndPause(durationMs = FADE_OUT_MS): Promise<void> {
  if (!audioEl) return;
  const audio = audioEl;
  intentionalPause = true;
  clearUnexpectedPauseTimer();
  await tweenVolume(audio, 0, durationMs);
  // Still the intentional close (toggle off or confirmed tab hide).
  if (!preferredOn || pausedForHidden) {
    audio.pause();
  } else {
    intentionalPause = false;
  }
}

function clearUnlockListeners() {
  unlockCleanups.forEach((fn) => fn());
  unlockCleanups = [];
}

function isSoundToggleEvent(event: Event): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(".sound-toggle"));
}

/**
 * Browsers block unmuted autoplay on return visits. If the visitor left sound
 * ON, restore that preference in the UI and start playback on the next
 * non-toggle user gesture (pointer / key / touch).
 */
function armGestureResume() {
  clearUnlockListeners();
  if (!preferredOn || typeof window === "undefined") return;

  const tryResume = (event: Event) => {
    if (!preferredOn) {
      clearUnlockListeners();
      return;
    }
    // Let the toggle's own click handler own on/off when it is the gesture.
    if (isSoundToggleEvent(event)) return;
    clearUnlockListeners();
    void fadeInAndPlay();
  };

  const opts: AddEventListenerOptions = { capture: true };
  const events = ["pointerdown", "keydown", "touchstart"] as const;
  for (const name of events) {
    window.addEventListener(name, tryResume, opts);
    unlockCleanups.push(() => window.removeEventListener(name, tryResume, opts));
  }
}

let didInitFromStorage = false;

function onStorageEvent(event: StorageEvent) {
  if (event.key !== SOUND_STORAGE_KEY) return;
  const next = event.newValue === "on";
  if (next === preferredOn) return;
  preferredOn = next;
  notify();
  if (next) {
    armGestureResume();
  } else {
    clearUnlockListeners();
    pausedForHidden = false;
    void fadeOutAndPause(FADE_OUT_MS);
  }
}

export function initBackgroundAudioFromStorage() {
  if (didInitFromStorage) return;
  didInitFromStorage = true;
  const stored = getStoredSoundPreference();
  preferredOn = stored === "on";
  notify();
  if (preferredOn) {
    armGestureResume();
  }
  window.addEventListener("storage", onStorageEvent);
}

export function setSoundPreferred(on: boolean) {
  persistPreference(on);
  if (on) {
    clearUnlockListeners();
    void fadeInAndPlay();
    return;
  }
  clearUnlockListeners();
  pausedForHidden = false;
  void fadeOutAndPause(FADE_OUT_MS);
}

export function toggleSoundPreferred() {
  setSoundPreferred(!preferredOn);
}

/**
 * Soft-nav / scroll-lock can pause the element while preference stays ON.
 * Call after route changes (and similar) so playback continues without a
 * second tap. Safe no-op when sound is off or already playing.
 */
export function syncBackgroundAudioPlayback() {
  if (!preferredOn) return;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    return;
  }
  if (audioEl && !audioEl.paused && audioEl.volume >= SOUND_MAX_VOLUME - 0.02) {
    return;
  }
  // Soft-nav pointerdown already counts as a user gesture on most engines;
  // still try — if autoplay blocks, preference stays ON for the next gesture.
  void fadeInAndPlay();
}

/** Tab hide/show — debounce hide so soft-nav flickers do not cut the loop. */
export function handleSoundVisibilityChange() {
  if (typeof document === "undefined") return;

  if (document.visibilityState === "hidden") {
    clearVisibilityHideTimer();
    visibilityHideTimer = setTimeout(() => {
      visibilityHideTimer = null;
      if (document.visibilityState !== "hidden") return;
      if (!audioEl || audioEl.paused || !preferredOn) return;
      pausedForHidden = true;
      void fadeOutAndPause(HIDE_FADE_MS);
    }, VISIBILITY_HIDE_DELAY_MS);
    return;
  }

  clearVisibilityHideTimer();
  if (pausedForHidden && preferredOn) {
    pausedForHidden = false;
    void fadeInAndPlay();
  } else if (preferredOn && audioEl?.paused) {
    // Visible again after an interruption that skipped our hide path.
    void fadeInAndPlay();
  }
}

export function disposeBackgroundAudio() {
  clearUnlockListeners();
  clearUnexpectedPauseTimer();
  clearVisibilityHideTimer();
  cancelFade();
  intentionalPause = true;
  if (audioEl) {
    audioEl.removeEventListener("pause", onAudioPause);
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
    audioEl.remove();
    audioEl = null;
  }
  if (audioHost) {
    audioHost.remove();
    audioHost = null;
  }
  pausedForHidden = false;
}
