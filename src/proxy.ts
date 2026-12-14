import { NextResponse, type NextRequest } from "next/server";

import { getRouteLocaleFromPathname } from "@/lib/i18n/routing";

/**
 * Sets `Content-Language` for crawlers. Path remains the source of truth for
 * en/ja; UI overlay locales stay client-side on English URLs.
 */
export function proxy(request: NextRequest) {
  const locale = getRouteLocaleFromPathname(request.nextUrl.pathname);
  const response = NextResponse.next();
  response.headers.set("Content-Language", locale === "ja" ? "ja" : "en");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets/|derived/|graph/|.*\\..*).*)",
  ],
};
