/**
 * Tiny "detent" haptic for the lightbox ruler: one light tick each time the
 * playhead crosses a line.
 *
 * The web has no single haptics API, so two paths are used:
 *  - Android (Chrome, Firefox, Samsung…): `navigator.vibrate`.
 *  - iOS / iPadOS Safari 17.4+: Safari plays a system haptic whenever a
 *    `<input type="checkbox" switch>` is toggled by a user gesture, so a hidden
 *    one is toggled through its label.
 *
 * Desktop browsers expose no haptics API, so on a laptop/desktop this is a
 * silent no-op (nothing is faked with sound). Every call is feature-detected
 * and wrapped so it can never throw.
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
    // Only iOS/iPadOS Safari turns the `switch` toggle into a haptic (iPadOS
    // reports itself as a Mac, hence the touch-points check).
    try {
      const ua = navigator.userAgent;
      supportsSwitch =
        !canVibrate() &&
        (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1));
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
      navigator.vibrate(6);
      return;
    }
    ensureSwitch()?.click();
  } catch {
    /* haptics are best-effort */
  }
}
