import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/cookie-name";

/**
 * Per-request CSP nonce, plus the one redirect that has to be an HTTP redirect.
 *
 * A static `'unsafe-inline'` in script-src makes every innerHTML sink a potential
 * XSS execution point. A nonce removes that: only scripts carrying the current
 * nonce run. The nonce is exposed as `x-nonce` so a component can read it.
 *
 * `/` is resolved here rather than in the page: a redirect thrown inside a Suspense
 * boundary is delivered to the browser as a meta refresh, so an unauthenticated
 * visitor got an empty page that sat still for a second. Middleware answers with a
 * real 307.
 */
export function middleware(request: NextRequest) {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const isDev = process.env.NODE_ENV !== "production";

  if (request.nextUrl.pathname === "/") {
    const signedIn = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    const target = signedIn ? "/papan" : "/masuk";
    const redirect = NextResponse.redirect(new URL(target, request.url), 307);
    redirect.headers.set("Cache-Control", "no-store");
    return redirect;
  }

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https://tiles.openfreemap.org https://s3.amazonaws.com https://tiles.maps.eox.at data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://tiles.openfreemap.org https://s3.amazonaws.com https://tiles.maps.eox.at",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|sw.js).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
