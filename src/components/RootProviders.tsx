import { Analytics } from "@vercel/analytics/next";

import { DeferredGlobalSiteHeader } from "@/components/DeferredGlobalSiteHeader";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PageTransitionProvider } from "@/components/PageTransitionProvider";
import { SeoJsonLd } from "@/components/SeoJsonLd";
import { SrSiteNav } from "@/components/SrOnlySeo";

/** Shared body chrome for both locale root layouts. */
export function RootProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SeoJsonLd />
      <a className="skip-link" href="#page-content">
        Skip to content
      </a>
      <SrSiteNav />
      <PageTransitionProvider>
        <LocaleProvider>
          <DeferredGlobalSiteHeader />
          <div id="page-content">{children}</div>
        </LocaleProvider>
      </PageTransitionProvider>
      <Analytics />
    </>
  );
}
