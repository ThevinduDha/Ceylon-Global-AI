import "server-only";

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

export function accountApi(token: string, fullName?: string) {
  const origin = process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000";
  if (process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1" ||
      process.env.NODE_ENV !== "development" || origin !== "http://127.0.0.1:8000") {
    throw new Error("Local account API is unavailable.");
  }
  return serverAuthFetch(origin + (fullName === undefined ? "/me" : "/me/profile"), {
    method: fullName === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: fullName === undefined ? undefined : JSON.stringify({ full_name: fullName }),
  });
}
