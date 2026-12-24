import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { BackgroundAudioProvider } from "@/components/BackgroundAudioProvider";
import { DeferredGlobalSiteHeader } from "@/components/DeferredGlobalSiteHeader";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PageTransitionProvider } from "@/components/PageTransitionProvider";
import { SeoJsonLd } from "@/components/SeoJsonLd";
import { SrSiteNav } from "@/components/SrOnlySeo";
import { getSeoCopy } from "@/lib/i18n/seo";
import type { RouteLocale } from "@/lib/i18n/routing";

/** Shared body chrome for both locale root layouts. */
export function RootProviders({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: RouteLocale;
}) {
  const copy = getSeoCopy(locale);

  return (
    <>
      <SeoJsonLd locale={locale} />
      <a className="skip-link" href="#page-content">
        {copy.skipToContent}
      </a>
      <SrSiteNav locale={locale} />
      <PageTransitionProvider>
        <LocaleProvider>
          <BackgroundAudioProvider />
          <DeferredGlobalSiteHeader />
          <div id="page-content">{children}</div>
        </LocaleProvider>
      </PageTransitionProvider>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
