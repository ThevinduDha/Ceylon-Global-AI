import "server-only";

import { setTimeout as delay } from "node:timers/promises";

const localWeb = "http://localhost:3000";
const localApi = "http://127.0.0.1:8000";

export function stagingEnabled() {
  return process.env.NODE_ENV === "production" && process.env.CEYLON_HOSTED_STAGING === "true" &&
    process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1";
}

export function stagingRequested() {
  return process.env.CEYLON_HOSTED_STAGING === "true";
}

export function stagingPasswordSignupEnabled() {
  return stagingEnabled() && process.env.CEYLON_STAGING_PASSWORD_SIGNUP === "true";
}

/** Explicit demo opt-in; ordinary local authentication retains email OTP. */
export function passwordSignupEnabled() {
  return stagingPasswordSignupEnabled() || (
    localAuthEnabled() && process.env.CEYLON_LOCAL_ACTOR_ACCESS === "true" &&
    process.env.CEYLON_LOCAL_PASSWORD_SIGNUP === "true"
  );
}

export function localAuthEnabled() {
  return !stagingRequested() && process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH === "1";
}

export function accountEnabled() {
  return localAuthEnabled() || stagingEnabled();
}

function httpsOrigin(value: string | undefined) {
  if (!value) throw new Error("Staging HTTPS origin is required.");
  const url = new URL(value);
  if (value !== url.origin || url.protocol !== "https:" || url.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname)) {
    throw new Error("Invalid staging HTTPS origin.");
  }
  return url.origin;
}

export function stagingConfig() {
  if (!stagingEnabled()) throw new Error("Hosted staging is unavailable.");
  const project = process.env.CEYLON_STAGING_PROJECT_REF;
  if (!project || !/^[a-z0-9]{20}$/.test(project) ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://" + project + ".supabase.co" ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "")) {
    throw new Error("Staging Supabase project configuration is invalid.");
  }
  const gatewayKey = process.env.CEYLON_STAGING_GATEWAY_KEY;
  const enrolmentKey = process.env.CEYLON_ACTOR_ENROLMENT_KEY;
  if (!gatewayKey || !/^[A-Za-z0-9_-]{32,128}$/.test(gatewayKey) ||
      !enrolmentKey || !/^[A-Za-z0-9_-]{32,128}$/.test(enrolmentKey) || gatewayKey === enrolmentKey) {
    throw new Error("Staging gateway and enrolment credentials are required.");
  }
  const webOrigin = httpsOrigin(process.env.CEYLON_STAGING_WEB_ORIGIN);
  const apiOrigin = httpsOrigin(process.env.CEYLON_API_ORIGIN);
  if (apiOrigin === webOrigin || apiOrigin === process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error("Staging API origin must be separate.");
  }
  return { webOrigin, apiOrigin, gatewayKey };
}

export function appOrigin(request?: Request) {
  if (stagingRequested()) return stagingConfig().webOrigin;
  return request ? new URL(request.url).origin : localWeb;
}

export function apiUrl(path: string) {
  const origin = stagingRequested() ? stagingConfig().apiOrigin : process.env.CEYLON_API_ORIGIN ?? localApi;
  if (!stagingRequested() && (!localAuthEnabled() || origin !== localApi)) throw new Error("Local API is unavailable.");
  if (!path.startsWith("/") || path.startsWith("//") || new URL(origin + path).origin !== origin) {
    throw new Error("Invalid API destination.");
  }
  return origin + path;
}

// Probe liveness before sending credentials or starting an enrolment. Render's
// edge can return a loading response while a suspended Free instance starts.
export async function waitForStagingApi() {
  if (!stagingRequested()) return true;
  const healthUrl = apiUrl("/health");
  const deadline = Date.now() + 85_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(healthUrl, {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(Math.min(5_000, Math.max(1, deadline - Date.now()))),
      });
      if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
        const health = await response.json();
        if (health?.status === "ok" && health.service === "ceylon-global-ai-api") return true;
      } else {
        await response.body?.cancel();
      }
      if (response.status >= 300 && response.status < 500) return false;
    } catch {
      // A short probe may expire while Render is waking. Only retry liveness.
    }
    const remaining = deadline - Date.now();
    if (remaining > 0) await delay(Math.min(2_000, remaining));
  }
  return false;
}

/** Attach the server-only gateway key solely to the exact configured API origin. */
export function stagingFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (!stagingRequested()) return fetch(input, init);
  const { apiOrigin, gatewayKey } = stagingConfig();
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.origin !== apiOrigin) return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set("X-Ceylon-Staging-Key", gatewayKey);
  return fetch(input, { ...init, headers, redirect: "error", cache: "no-store" });
}
