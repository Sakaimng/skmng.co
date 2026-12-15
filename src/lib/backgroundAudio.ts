import { safeLocalStorage } from "@/lib/safeStorage";

export const SOUND_STORAGE_KEY = "skmng-sound";
export const SOUND_CHANGED_EVENT = "skmng:sound-changed";

export type SoundPreference = "on" | "off";

/** Modest background level — never full volume. */
export const SOUND_MAX_VOLUME = 0.55;
const FADE_IN_MS = 1750;
const FADE_OUT_MS = 1600;
const HIDE_FADE_MS = 220;

const AUDIO_SOURCES: ReadonlyArray<{ src: string; type: string }> = [
  { src: "/audio/hommage-loop.webm", type: "audio/webm; codecs=opus" },
  { src: "/audio/hommage-loop.mp3", type: "audio/mpeg" },
  { src: "/audio/hommage-loop.m4a", type: "audio/mp4" },
];

type Listener = () => void;

let preferredOn = false;
let audioEl: HTMLAudioElement | null = null;
let fadeRaf: number | null = null;
let fadeToken = 0;
let pausedForHidden = false;
let unlockCleanups: Array<() => void> = [];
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

/** Create the element only when sound is first requested (lazy download). */
function ensureAudio(): HTMLAudioElement {
  if (audioEl) return audioEl;

  const audio = document.createElement("audio");
  audio.preload = "none";
  audio.loop = true;
  audio.controls = false;
  audio.setAttribute("playsinline", "");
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

  audio.style.display = "none";
  document.body.appendChild(audio);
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
  try {
    if (audio.paused) {
      audio.volume = 0;
      await audio.play();
    }
    await tweenVolume(audio, SOUND_MAX_VOLUME, FADE_IN_MS);
  } catch {
    /* Autoplay / gesture failures leave preference intact for the next gesture. */
  }
}

async function fadeOutAndPause(durationMs = FADE_OUT_MS): Promise<void> {
  if (!audioEl) return;
  const audio = audioEl;
  await tweenVolume(audio, 0, durationMs);
  if (!preferredOn || pausedForHidden || audio.volume === 0) {
    audio.pause();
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

/** Tab hide/show — quick fade when leaving; resume only if still preferred on. */
export function handleSoundVisibilityChange() {
  if (typeof document === "undefined") return;
  if (document.visibilityState === "hidden") {
    if (!audioEl || audioEl.paused || !preferredOn) return;
    pausedForHidden = true;
    void fadeOutAndPause(HIDE_FADE_MS);
    return;
  }
  if (pausedForHidden && preferredOn) {
    pausedForHidden = false;
    void fadeInAndPlay();
  }
}

export function disposeBackgroundAudio() {
  clearUnlockListeners();
  cancelFade();
  if (audioEl) {
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
    audioEl.remove();
    audioEl = null;
  }
  pausedForHidden = false;
}
