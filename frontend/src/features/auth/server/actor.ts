import "server-only";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { serverAuthFetch } from "@/lib/supabase/server";

export const actors = z.enum(["artisan", "buyer", "operator"]);
const actorResponse = z.strictObject({
  role: actors,
  account_state: z.literal("active"),
  destination: z.enum(["/dashboard", "/buyer/dashboard", "/operator/dashboard"]),
});
const pending = z.strictObject({ continuation: z.string().regex(/^[0-9a-f]{64}$/) });
const cookieName = "cgai-enrolment";
const continuationOptions = {
  httpOnly: true,
  sameSite: "strict",
  path: "/auth/callback",
  maxAge: 1800,
} as const;

export function actorAccessEnabled() {
  return process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH === "1" && process.env.CEYLON_LOCAL_ACTOR_ACCESS === "true";
}

function api(path: string, init: RequestInit) {
  const origin = process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000";
  if (!actorAccessEnabled() || origin !== "http://127.0.0.1:8000") {
    throw new Error("Local actor access is unavailable");
  }
  return serverAuthFetch(origin + path, init);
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
}) {
  const store = await cookies();
  const existing = pending.shape.continuation.safeParse(store.get(cookieName)?.value);
  const continuation = existing.success ? existing.data : randomBytes(32).toString("hex");
  if (!existing.success) store.set(cookieName, continuation, continuationOptions);
  const response = await api("/auth/enrol/" + role, {
    method: "POST", headers: coordinatorHeaders(),
    body: JSON.stringify({ ...fields, continuation }),
  });
  if (response.status !== 202) return false;
  const result = pending.parse(await response.json());
  store.set(cookieName, result.continuation, continuationOptions);
  return true;
}

export async function completeSignup(token: string) {
  const store = await cookies();
  const continuation = store.get(cookieName)?.value;
  if (!continuation) return true;
  const response = await api("/auth/enrol/complete", {
    method: "POST", headers: coordinatorHeaders(token), body: JSON.stringify({ continuation }),
  });
  if (response.status !== 204) return false;
  await clearEnrolment();
  return true;
}

export async function clearEnrolment() {
  (await cookies()).set(cookieName, "", {
    ...continuationOptions, maxAge: 0,
  });
}
