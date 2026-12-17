import "server-only";

import { getSupabaseConfig } from "@/lib/supabase/config";
import { serverAuthFetch } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const zero = "00000000-0000-0000-0000-000000000000";

function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value) && value !== zero;
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

function jsonPart(value: string): Record<string, unknown> {
  const part: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(decode(value)));
  if (typeof part !== "object" || part === null || Array.isArray(part)) throw new Error("Invalid token part");
  return part as Record<string, unknown>;
}

type DemoActor = "artisan" | "buyer" | "operator";

function demoIdentity(user: Record<string, unknown>): DemoActor | undefined {
  const metadata = user.app_metadata;
  if (!metadata || typeof metadata !== "object" || !("cgai_fixture" in metadata) ||
    metadata.cgai_fixture !== "cgai-h7-demo-v1") return undefined;
  return (["artisan", "buyer", "operator"] as const).find((role) => user.email === `${role}@demo.example`);
}

export type Admission = { status: 200; id: string; displayName?: string; demoActor?: DemoActor } | { status: 401 | 403 | 503 };

export async function checkAdmission(bearer: string): Promise<Admission> {
  if (bearer.length > 16384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(bearer)) return { status: 401 };
  const [encodedHeader, encodedClaims, signature] = bearer.split(".");
  let claims: Record<string, unknown>;
  let kid: string;
  try {
    const header = jsonPart(encodedHeader);
    if (header.alg !== "ES256" || header.typ !== "JWT" ||
      typeof header.kid !== "string" || !/^[\w-]{1,128}$/.test(header.kid) ||
      ["jku", "jwk", "x5u", "x5c", "crit"].some((name) => name in header)) return { status: 401 };
    kid = header.kid;
    claims = jsonPart(encodedClaims);
  } catch {
    return { status: 401 };
  }

  try {
    const { url, publishableKey } = getSupabaseConfig();
    const issuer = url + "/auth/v1";
    const headers = { apikey: publishableKey };
    const response = await serverAuthFetch(issuer + "/.well-known/jwks.json", { headers });
    if (!response.ok) return { status: 503 };
    const { keys } = await response.json();
    if (!Array.isArray(keys) || !keys.length || keys.length > 8) return { status: 503 };
    const matches = keys.filter((key) => key?.kid === kid);
    if (!matches.length) return { status: 401 };
    const [key] = matches;
    if (matches.length !== 1 || key.alg !== "ES256" || key.kty !== "EC" ||
      key.crv !== "P-256" || key.use !== "sig" ||
      !Array.isArray(key.key_ops) || key.key_ops.length !== 1 || key.key_ops[0] !== "verify" ||
      ["d", "k", "jku", "x5u", "x5c"].some((name) => name in key)) return { status: 503 };
    const publicKey = await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    let valid: boolean;
    try {
      valid = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" }, publicKey, decode(signature),
        new TextEncoder().encode(encodedHeader + "." + encodedClaims),
      );
    } catch {
      return { status: 401 };
    }
    if (!valid) return { status: 401 };

    const { sub, aud, iat, exp, session_id, nbf, amr } = claims;
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== issuer || !(aud === "authenticated" ||
      (Array.isArray(aud) && aud.length === 1 && aud[0] === "authenticated")) ||
      !isUuid(sub) || !isUuid(session_id) || claims.role !== "authenticated" ||
      claims.is_anonymous !== false || "client_id" in claims ||
      (claims.aal !== "aal1" && claims.aal !== "aal2") ||
      typeof iat !== "number" || !Number.isSafeInteger(iat) || iat <= 0 || iat > now ||
      typeof exp !== "number" || !Number.isSafeInteger(exp) || exp <= now || exp <= iat || exp - iat > 3600 ||
      (nbf !== undefined && (typeof nbf !== "number" || !Number.isSafeInteger(nbf) || nbf <= 0 || nbf >= exp || nbf > now))) {
      return { status: 401 };
    }

    if (!Array.isArray(amr) || amr.length !== 1 || !amr[0] ||
      Object.keys(amr[0]).length !== 2 || amr[0].method !== "password" ||
      !Number.isSafeInteger(amr[0].timestamp) || amr[0].timestamp <= 0 || amr[0].timestamp > iat) {
      return { status: 403 };
    }
    const lookup = await serverAuthFetch(issuer + "/user", { headers: { ...headers, Authorization: "Bearer " + bearer } });
    const user = await lookup.json();
    if (!user || typeof user !== "object" || Array.isArray(user)) return { status: 503 };
    if ((lookup.status === 401 || lookup.status === 403) &&
      ["session_not_found", "session_expired", "bad_jwt", "user_not_found"].includes(user.error_code)) return { status: 401 };
    if (!lookup.ok || typeof user.id !== "string" || !("email_confirmed_at" in user)) return { status: 503 };
    if (user.id !== sub || ("session_id" in user && user.session_id !== session_id)) return { status: 401 };
    if (user.email_confirmed_at === null || user.email_confirmed_at === "") return { status: 403 };
    if (typeof user.email_confirmed_at !== "string") return { status: 503 };
    const name: unknown = user.user_metadata?.full_name;
    const displayName = typeof name === "string" && name.length <= 100 && name.trim() ? name.trim() : undefined;
    const demoActor = demoIdentity(user);
    return { status: 200, id: sub, ...(displayName ? { displayName } : {}), ...(demoActor ? { demoActor } : {}) };
  } catch {
    return { status: 503 };
  }
}
