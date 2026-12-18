import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseConfig } from "@/lib/supabase/config";
import { accountEnabled, stagingConfig, stagingRequested } from "@/lib/staging/runtime";
import { authCookieOptions, serverAuthFetch } from "@/lib/supabase/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (stagingRequested()) {
    try {
      const { webOrigin } = stagingConfig();
      if (request.headers.get("host") !== new URL(webOrigin).host) {
        if (process.env.VERCEL_ENV === "preview" &&
            request.headers.get("host") === process.env.VERCEL_URL &&
            (request.method === "GET" || request.method === "HEAD")) {
          const destination = new URL(webOrigin);
          destination.pathname = request.nextUrl.pathname;
          destination.search = request.nextUrl.search;
          return NextResponse.redirect(destination, {
            headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
          });
        }
        return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
      }
    } catch {
      return new NextResponse(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  const protectedRoute = /^\/(?:account|onboarding|dashboard|artisan|buyer|operator|settings|products|orders|portfolio|market-intelligence|export-consultant|export-readiness|api\/(?:products|portfolio|export-consultant|marketplace|reports))(?:\/|$)/.test(request.nextUrl.pathname);
  if (!protectedRoute) return response;
  response.headers.set("Cache-Control", "private, no-store");
  if (!accountEnabled()) return response;
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const client = createServerClient(url, publishableKey, {
      cookieOptions: authCookieOptions(url),
      global: { fetch: serverAuthFetch },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          const previous = response;
          response = NextResponse.next({ request });
          previous.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
          values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // Refresh transport only. Protected pages independently verify admission.
    await client.auth.getSession();
  } catch {
    // The account page fails closed when provider verification is unavailable.
  }
  response.headers.set("Cache-Control", "private, no-store");
  if (stagingRequested()) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

// Static public files can be served independently. All application pages and API
// routes use the staging canonical-host check, including public showcase routes.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|fonts/).*)"] };
