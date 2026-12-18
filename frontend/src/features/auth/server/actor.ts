import "server-only";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { apiUrl, localAuthEnabled, stagingEnabled } from "@/lib/staging/runtime";
import { serverAuthFetch } from "@/lib/supabase/server";

export const actors = z.enum(["artisan", "buyer", "operator"]);
const actorResponse = z.strictObject({
  role: actors,
  account_state: z.literal("active"),
  destination: z.enum(["/dashboard", "/buyer/dashboard", "/operator/dashboard"]),
});
const pending = z.strictObject({ continuation: z.string().regex(/^[0-9a-f]{64}$/) });
const cookieName = "cgai-enrolment";
function continuationOptions() { return {
  secure: stagingEnabled(),
  httpOnly: true,
  sameSite: "strict",
  path: "/auth/callback",
  maxAge: 1800,
} as const; }

export function actorAccessEnabled() {
  return stagingEnabled() || (localAuthEnabled() && process.env.CEYLON_LOCAL_ACTOR_ACCESS === "true");
}

function api(path: string, init: RequestInit) {
  if (!actorAccessEnabled()) throw new Error("Actor access is unavailable");
  return serverAuthFetch(apiUrl(path), init);
}

export function actorDashboardApi(token: string, path: `/me/${"buyer" | "operator"}/${string}`, method = "GET") {
  return api(path, { method, headers: { Authorization: "Bearer " + token } });
}

export async function actorSnapshot(token: string) {
  const response = await api("/me/actor", { headers: { Authorization: "Bearer " + token } });
  if (response.status === 401 || response.status === 403) return { status: response.status } as const;
  return response.ok
    ? { status: 200, actor: actorResponse.parse(await response.json()) } as const
    : { status: 503 } as const;
}

export async function workspaceAccess(token: string, role: z.infer<typeof actors>): Promise<number> {
  const response = await api("/me/" + role + "/workspace", { headers: { Authorization: "Bearer " + token } });
  if (!response.ok) return response.status;
  return z.strictObject({ access: z.literal("granted") }).safeParse(await response.json()).success ? 200 : 503;
}

function coordinatorHeaders(token?: string) {
  const key = process.env.CEYLON_ACTOR_ENROLMENT_KEY;
  if (!key || key.length < 32) throw new Error("Missing local enrolment coordinator key");
  return {
    "Content-Type": "application/json",
    "X-Ceylon-Enrolment": key,
    ...(token ? { Authorization: "Bearer " + token } : {}),
  };
}

export async function startEnrolment(role: "artisan" | "buyer", fields: {
  email: string; password: string; full_name: string;
}, passwordSignup = false) {
  const store = await cookies();
  const existing = pending.shape.continuation.safeParse(store.get(cookieName)?.value);
  const continuation = existing.success ? existing.data : randomBytes(32).toString("hex");
  if (!existing.success) store.set(cookieName, continuation, continuationOptions());
  const response = await api("/auth/enrol/" + role + (passwordSignup ? "/password" : ""), {
    method: "POST", headers: coordinatorHeaders(),
    body: JSON.stringify({ ...fields, continuation }),
  });
  if (response.status !== 202) {
    if (passwordSignup && (response.status === 409 || response.status === 422)) await clearEnrolment();
    return response.status;
  }
  const result = pending.parse(await response.json());
  store.set(cookieName, result.continuation, continuationOptions());
  return 202;
}

export async function completeSignup(token: string, passwordRole?: "artisan" | "buyer") {
  const store = await cookies();
  const continuation = store.get(cookieName)?.value;
  if (!continuation) return !passwordRole;
  const response = await api(passwordRole ? "/auth/enrol/complete-password" : "/auth/enrol/complete", {
    method: "POST", headers: coordinatorHeaders(token), body: JSON.stringify({ continuation, expected_role: passwordRole }),
  });
  if (response.status !== 204) return false;
  await clearEnrolment();
  return true;
}

export async function clearEnrolment() {
  (await cookies()).set(cookieName, "", {
    ...continuationOptions(), maxAge: 0,
  });
}
