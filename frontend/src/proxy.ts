import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseConfig } from "@/lib/supabase/config";
import { authCookieOptions, serverAuthFetch } from "@/lib/supabase/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  if (process.env.NODE_ENV !== "development" || process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1") return response;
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
  return response;
}

export const config = { matcher: ["/account", "/onboarding", "/dashboard", "/artisan/:path*", "/buyer/:path*", "/operator/:path*", "/settings/:path*", "/products/:path*", "/api/products/:path*", "/portfolio/:path*", "/api/portfolio/:path*", "/market-intelligence", "/export-consultant/:path*", "/api/export-consultant/:path*", "/export-readiness"] };
