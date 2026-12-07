import "server-only";

import { accountSnapshotSchema, type BusinessInput } from "@/features/business/onboarding-contract";
import type { BusinessReplacement } from "@/features/business/business-settings-contract";
import { createSupabaseServerClient, serverAuthFetch } from "@/lib/supabase/server";
import { checkAdmission } from "./admission";

export async function accountSession() {
  if (process.env.NODE_ENV !== "development" || process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1") {
    return { status: 503 } as const;
  }
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.getSession();
    if (error) {
      return { status: error.name === "AuthSessionMissingError" ||
        ["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "bad_jwt"].includes(error.code ?? "") ? 401 : 503 } as const;
    }
    const token = data.session?.access_token;
    if (!token) return { status: 401 } as const;
    const decision = await checkAdmission(token);
    return decision.status === 200 ? { ...decision, token } : decision;
  } catch {
    return { status: 503 } as const;
  }
}

export async function loadAccount() {
  const session = await accountSession();
  return session.status === 200 ? accountSnapshot(session.token, session.id) : session;
}

export function accountApi(token: string, fullName?: string) {
  return authenticatedApi(token, fullName === undefined ? "/me" : "/me/profile",
    fullName === undefined ? undefined : { full_name: fullName });
}

export function completeBusiness(token: string, business: BusinessInput) {
  return authenticatedApi(token, "/me/onboarding/complete", business);
}

export function updateBusiness(token: string, replacement: BusinessReplacement) {
  return authenticatedApi(token, "/me/business", replacement, "PUT");
}

function authenticatedApi(
  token: string,
  path: "/me" | "/me/profile" | "/me/onboarding/complete" | "/me/business",
  body?: object,
  method = body === undefined ? "GET" : "POST",
) {
  const origin = process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000";
  if (process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1" ||
      process.env.NODE_ENV !== "development" || origin !== "http://127.0.0.1:8000") {
    throw new Error("Local account API is unavailable.");
  }
  return serverAuthFetch(origin + path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function accountSnapshot(token: string, id: string) {
  try {
    const response = await accountApi(token);
    if (response.status === 401 || response.status === 403) return { status: response.status } as const;
    if (response.ok) {
      const account = accountSnapshotSchema.safeParse(await response.json());
      if (account.success && account.data.id === id) return { status: 200, account: account.data } as const;
    }
  } catch {
    // Fail closed if the transport or account contract is unavailable.
  }
  return { status: 503 } as const;
}
