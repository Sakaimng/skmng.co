/**
 * Soft-nav chrome handoff.
 *
 * Light-mode nav uses `mix-blend-mode: difference` while archive/work flags are
 * on the body. Clearing those flags on unmount (before the next page sets its
 * own) snaps the blend mode for a frame — a nav / LIVE / theme flicker on the
 * first soft route changes.
 *
 * While a soft nav is in flight we:
 * 1. Freeze the difference blend via `data-chrome-blend-freeze`
 * 2. Defer attr clears until the destination has applied its chrome flags
 * 3. Lift the freeze only after attrs settle (no intermediate “normal” frame)
 */

import { ARCHIVE_CHROME_BRIGHT_ATTR } from "@/lib/archiveChromeAttrs";
import { WORK_CHROME_ATTR } from "@/lib/workChromeAttrs";

const BLEND_FREEZE_ATTR = "data-chrome-blend-freeze";

let softNavLocked = false;
let pendingClearArchiveBright = false;
let pendingClearWorkChrome = false;

function isLightMode() {
  return (
    typeof document !== "undefined" &&
    !document.documentElement.classList.contains("dark")
  );
}

function hasDifferenceChrome() {
  if (typeof document === "undefined") return false;
  return (
    document.body.hasAttribute(ARCHIVE_CHROME_BRIGHT_ATTR) ||
    document.body.hasAttribute(WORK_CHROME_ATTR) ||
    document.documentElement.hasAttribute(WORK_CHROME_ATTR)
  );
}

function applyArchiveBright(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    document.body.setAttribute(ARCHIVE_CHROME_BRIGHT_ATTR, "1");
  } else {
    document.body.removeAttribute(ARCHIVE_CHROME_BRIGHT_ATTR);
  }
}

function applyWorkChrome(active: boolean) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (active) {
    root.setAttribute(WORK_CHROME_ATTR, "1");
    document.body.setAttribute(WORK_CHROME_ATTR, "1");
  } else {
    root.removeAttribute(WORK_CHROME_ATTR);
    document.body.removeAttribute(WORK_CHROME_ATTR);
  }
}

function setBlendFreeze(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    document.body.setAttribute(BLEND_FREEZE_ATTR, "1");
  } else {
    document.body.removeAttribute(BLEND_FREEZE_ATTR);
  }
}

export function beginSoftNavChromeHandoff() {
  softNavLocked = true;
  // Freeze the current difference look so attr clears cannot snap chrome mid-leave.
  if (isLightMode() && hasDifferenceChrome()) {
    setBlendFreeze(true);
  }
}

export function isSoftNavChromeLocked() {
  return softNavLocked;
}

/** @returns true if the clear was deferred. */
export function deferrableClearArchiveBright() {
  if (softNavLocked) {
    pendingClearArchiveBright = true;
    return true;
  }
  applyArchiveBright(false);
  return false;
}

/** @returns true if the clear was deferred. */
export function deferrableClearWorkChrome() {
  if (softNavLocked) {
    pendingClearWorkChrome = true;
    return true;
  }
  applyWorkChrome(false);
  return false;
}

export function setArchiveBrightImmediate(active: boolean) {
  if (active) pendingClearArchiveBright = false;
  applyArchiveBright(active);
}

export function setWorkChromeImmediate(active: boolean) {
  if (active) pendingClearWorkChrome = false;
  applyWorkChrome(active);
}

/**
 * Apply deferred clears and unlock. Call from soft-nav enter after the
 * destination page's layout effects have run (React runs children first).
 */
export function flushSoftNavChromeHandoff() {
  softNavLocked = false;

  if (pendingClearArchiveBright) {
    pendingClearArchiveBright = false;
    applyArchiveBright(false);
  }
  if (pendingClearWorkChrome) {
    pendingClearWorkChrome = false;
    applyWorkChrome(false);
  }

  // If the destination still needs difference, real attrs keep the look —
  // dropping the freeze is a no-op visually. If not, freeze was holding the
  // old look; removing it would snap — keep freeze only when still needed.
  if (hasDifferenceChrome()) {
    setBlendFreeze(false);
  } else if (document.body.getAttribute(BLEND_FREEZE_ATTR) === "1") {
    // Going difference → normal: drop freeze on the next frame so paint has
    // settled page content under the chrome first.
    requestAnimationFrame(() => {
      setBlendFreeze(false);
    });
  }
}
