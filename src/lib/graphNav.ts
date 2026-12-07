/**
 * Soft-nav handoff for `/graph`.
 * Kept in module memory (not sessionStorage) so React Strict Mode remounts
 * still see the flag — consuming from storage on the first mount let the
 * remount run a hard intro that `killTweensOf`'d the provider enter tween and
 * left `navigatingRef` stuck true.
 */
let softEnterPending = false;

export function markGraphSoftEnter() {
  softEnterPending = true;
}

export function peekGraphSoftEnter() {
  return softEnterPending;
}

export function clearGraphSoftEnter() {
  softEnterPending = false;
}
