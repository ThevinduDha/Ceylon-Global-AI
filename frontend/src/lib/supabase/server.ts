import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { stagingFetch } from "@/lib/staging/runtime";
import { getSupabaseConfig } from "./config";

export function serverAuthFetch(input: RequestInfo | URL, init?: RequestInit) {
  return stagingFetch(input, {
    ...init, cache: "no-store", redirect: "error",
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(4000)]) : AbortSignal.timeout(4000),
  });
}

export function authCookieOptions(url: string) {
  return { name: "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token", secure: url.startsWith("https:"), sameSite: "lax" as const, path: "/" };
}

export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookieOptions: authCookieOptions(url),
    global: { fetch: serverAuthFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(updates) {
        try {
          for (const { name, value, options } of updates) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can read cookies, but cookie writes need a mutable context.
        }
      },
    },
  });
}
