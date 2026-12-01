import { PreloaderLogoWordmark } from "@/components/PreloaderLogoWordmark";

/**
 * Static Suspense fallback for the home archive client boundary.
 * Paints the branded shell in the first HTML response so the page is never an
 * empty black frame while JS boots / searchParams hydrate.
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
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="preloader-logo-stage relative shrink-0 opacity-90">
          <PreloaderLogoWordmark className="block h-full w-full" />
        </div>
      </div>
    </div>
  );
}
