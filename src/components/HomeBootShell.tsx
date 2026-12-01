/**
 * Static boot shell — solid brand field only.
 * No wordmark here: a visible logo before GSAP starts causes a refresh flicker.
 */
export function HomeBootShell() {
  return (
    <div
      data-preloader-root
      data-home-boot-shell
      className="fixed inset-0 z-[120] overflow-hidden bg-background"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading site"
    />
  );
}
