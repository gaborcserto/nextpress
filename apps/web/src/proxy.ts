import { searchEngineIndexingPermitted } from "@nextpress/shared/discovery-settings";
import {
  newRequestId,
  renderRequestIdHeader,
  requestIdHeader,
} from "@nextpress/shared/request-correlation";
import { NextResponse } from "next/server";

import { isLocale } from "./lib/i18n/messages";
import {
  isPublicPath,
  localizedHref,
  localeHeader,
  pathLocale,
  stripLocalePrefix,
} from "./lib/i18n/routing";
import { livePreviewSecurityHeaders } from "./lib/security/headers";

import type { NextRequest } from "next/server";

export const config = {
  // Shared layouts and the sitemap also make API requests outside localized routes.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

export function proxy(request: NextRequest) {
  const response = routeRequest(request);

  // Framing for Live Preview depends on the deployment's Admin origin, so it is read per request
  // rather than baked into the build; the static headers in next.config exclude this path.
  if (request.nextUrl.pathname === "/live-preview") {
    for (const header of livePreviewSecurityHeaders(
      process.env.NODE_ENV === "production",
    )) {
      response.headers.set(header.key, header.value);
    }
  }

  // A restricted deployment is non-indexable on every response, including ones that bypass page metadata.
  if (!searchEngineIndexingPermitted(process.env)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

function routeRequest(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const locale = pathLocale(pathname);
  const publicPath = stripLocalePrefix(pathname);
  const requestHeaders = new Headers(request.headers);
  const requestId = newRequestId();
  requestHeaders.set(renderRequestIdHeader, requestId);
  // Never accept a caller-supplied locale header as routing authority.
  const previewLocale = request.nextUrl.searchParams.get("locale");
  requestHeaders.set(
    localeHeader,
    pathname === "/live-preview" && isLocale(previewLocale)
      ? previewLocale
      : (locale ?? "en"),
  );

  if (!isPublicPath(publicPath)) {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set(requestIdHeader, requestId);

    return response;
  }

  const canonicalPath = localizedHref(publicPath, locale ?? "en");

  if (!locale || pathname !== canonicalPath) {
    const destination = new URL(request.url);
    destination.pathname = canonicalPath;

    const response = NextResponse.redirect(destination, 308);
    response.headers.set(requestIdHeader, requestId);

    return response;
  }

  const destination = new URL(request.url);
  destination.pathname = publicPath;

  const response = NextResponse.rewrite(destination, {
    request: { headers: requestHeaders },
  });
  response.headers.set(requestIdHeader, requestId);

  return response;
}
