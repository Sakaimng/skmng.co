/**
 * Tiny "detent" haptic for the lightbox ruler: one light tick each time the
 * playhead crosses a line.
 *
 * The web has no single haptics API, so two paths are used:
 *  - Anything with `navigator.vibrate` (Android Chrome, Firefox, Samsung…).
 *  - Safari (iOS, iPadOS, and macOS): Safari plays a system haptic whenever a
 *    `<input type="checkbox" switch>` is toggled by a user gesture, so a hidden
 *    one is toggled through its label. Only iOS/iPadOS 17.4+ is known to
 *    actually produce the tap; elsewhere the toggle is harmless.
 *
 * Browsers with neither (desktop Chrome, Edge, Firefox) expose no haptics API,
 * so the call is a silent no-op there. Every call is feature-detected and
 * wrapped so it can never throw.
 */

let switchLabel: HTMLLabelElement | null = null;
let probed = false;
let supportsSwitch = false;

function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

function ensureSwitch(): HTMLLabelElement | null {
  if (switchLabel?.isConnected) return switchLabel;
  if (typeof document === "undefined") return null;
  if (!probed) {
    probed = true;
    // Safari-family only: every iOS/iPadOS browser is WebKit, and macOS Safari
    // is the one desktop browser that renders the `switch` control.
    try {
      const ua = navigator.userAgent;
      const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      const safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(ua);
      supportsSwitch = !canVibrate() && (ios || safari);
    } catch {
      supportsSwitch = false;
    }
  }
  if (!supportsSwitch) return null;

  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText =
    "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  switchLabel = label;
  return label;
}

/** One light tick. Safe to call from any pointer/touch/click handler. */
export function hapticTick(): void {
  try {
    if (canVibrate()) {
      navigator.vibrate(10);
      return;
    }
    ensureSwitch()?.click();
  } catch {
    /* haptics are best-effort */
  }
}
