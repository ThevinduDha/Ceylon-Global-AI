import { createClient, type AuthError, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { z } from "zod";

import { accountEnabled, appOrigin, stagingRequested, stagingConfig, stagingPasswordSignupEnabled, waitForStagingApi } from "@/lib/staging/runtime";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { authCookieOptions, createSupabaseServerClient, serverAuthFetch } from "@/lib/supabase/server";
import en from "@/i18n/messages/en.json";
import {
  forgotPasswordSchema, fullNameSchema, loginSchema, registrationSchema, resetPasswordSchema, verifyEmailSchema,
} from "@/features/auth/schemas/auth-schemas";
import { accountDestination } from "@/features/auth/account-destination";
import { accountApi, accountSession, accountSnapshot } from "@/features/auth/server/account";
import { checkAdmission } from "@/features/auth/server/admission";
import { actorAccessEnabled, actorSnapshot, actors, clearEnrolment, completeSignup, startEnrolment } from "@/features/auth/server/actor";
import { demoPassword, demoSwitchEnabled } from "@/features/auth/server/demo-switch";
import type { FormError } from "@/features/auth/types/auth";

export const maxDuration = 120;

const input = z.discriminatedUnion("intent", [
  loginSchema.extend({ intent: z.literal("login"), portal: actors.optional() }).strict(),
  registrationSchema.safeExtend({ intent: z.literal("register"), portal: z.enum(["artisan", "buyer"]).optional() }).strict(),
  verifyEmailSchema.extend({ intent: z.literal("verify_email") }).strict(),
  forgotPasswordSchema.extend({ intent: z.literal("resend") }).strict(),
  forgotPasswordSchema.extend({ intent: z.literal("forgot_password") }).strict(),
  resetPasswordSchema.safeExtend({ intent: z.literal("reset_password") }).strict(),
  z.strictObject({ intent: z.literal("logout") }),
  z.strictObject({ intent: z.literal("switch_demo_actor"), portal: actors }),
  z.strictObject({ intent: z.literal("login_demo_actor"), portal: actors }),
  z.strictObject({ intent: z.literal("profile"), fullName: fullNameSchema }),
]);

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const success = (result: object) => json({ status: "success", result });
const failure = (code: FormError["code"], status: number, detail?: FormError["detail"]) =>
  json({ status: "error", formError: { code, message: en.Auth.errors[detail ?? code], detail } }, status);
const unavailable = () => failure("service_unavailable", 503);
const credentials = (status = 401) => failure("invalid_credentials", status);

function authFailure(error: AuthError, proof = false) {
  if (error.status === 429) return failure("rate_limited", 429);
  if (!error.status || error.status >= 500) return unavailable();
  return proof
    ? failure("invalid_or_expired_code", 403)
    : credentials();
}

// Bound requests reaching the provider even when all users share its loopback IP.
// The provider still enforces the per-account resend interval and OTP limits.
let windowEnd = 0;
let submissions = 0;
function allowAuthSubmission() {
  const now = Date.now();
  if (now >= windowEnd) {
    windowEnd = now + 60_000;
    submissions = 0;
  }
  return ++submissions <= 60;
}

async function readInput(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function clearSessionCookies(url: string) {
  const store = await cookies();
  const { name, ...options } = authCookieOptions(url);
  for (const cookie of store.getAll()) {
    if (cookie.name === name || cookie.name.startsWith(name + ".")) {
      store.set(cookie.name, "", { ...options, maxAge: 0 });
    }
  }
}

type Portal = (typeof actors.options)[number];
const switching = new Set<string>();

async function passwordLogin(auth: SupabaseClient["auth"], url: string, email: string, password: string,
  portal?: Portal, demo = false, registration?: { role: "artisan" | "buyer"; fullName: string }) {
  const signin = await auth.signInWithPassword({ email, password });
  if (signin.error) return authFailure(signin.error);
  const session = signin.data.session;
  if (!session) return unavailable();
  let committed = false;
  try {
    const decision = await checkAdmission(session.access_token);
    if (decision.status !== 200) return decision.status === 503 ? unavailable() : credentials(decision.status);
    if (demo && decision.demoActor !== portal) return credentials(403);
    if (registration && !await completeSignup(session.access_token, registration.role)) return unavailable();
    const actor = actorAccessEnabled() ? await actorSnapshot(session.access_token) : undefined;
    if (actor && actor.status !== 200) return actor.status === 503 ? unavailable() : credentials(actor.status);
    if (portal && actor?.actor.role !== portal) return credentials(403);
    let destination: string;
    if (!actor || actor.actor.role === "artisan") {
      if (registration) {
        const profile = await accountApi(session.access_token, registration.fullName);
        if (!profile.ok) return unavailable();
      }
      const snapshot = await accountSnapshot(session.access_token, decision.id);
      if (snapshot.status !== 200) return snapshot.status === 503 ? unavailable() : credentials(snapshot.status);
      destination = accountDestination(snapshot.account);
    } else {
      destination = actor.actor.destination;
    }
    const client = await createSupabaseServerClient();
    const saved = await client.auth.setSession({
      access_token: session.access_token, refresh_token: session.refresh_token,
    });
    if (saved.error || saved.data.session?.access_token !== session.access_token || saved.data.user?.id !== decision.id) {
      await clearSessionCookies(url);
      return unavailable();
    }
    committed = true;
    return success({ kind: "authenticated", destination });
  } finally {
    if (!committed) await auth.admin.signOut(session.access_token, "local").catch(() => undefined);
  }
}

export async function POST(request: Request) {
  if (!accountEnabled()) return unavailable();
  if (stagingRequested()) {
    try { stagingConfig(); } catch { return unavailable(); }
  }
  if (request.headers.get("origin") !== appOrigin() ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return failure("invalid_input", 403);
  }

  const parsed = input.safeParse(await readInput(request));
  if (!parsed.success) return failure("invalid_input", 422);

  const fields = parsed.data;
  if ((fields.intent === "switch_demo_actor" || fields.intent === "login_demo_actor") &&
      (!demoSwitchEnabled() || request.headers.get("host") !== "localhost:3000")) return json({}, 404);
  if (["register", "resend", "forgot_password", "verify_email", "reset_password", "login", "switch_demo_actor", "login_demo_actor"].includes(fields.intent) && !allowAuthSubmission()) {
    return failure("rate_limited", 429);
  }
  const email = "email" in fields ? fields.email.trim() : "";
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const auth = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: serverAuthFetch },
    }).auth;
    switch (fields.intent) {
      case "register": {
        if (actorAccessEnabled()) {
          const role = fields.portal ?? "artisan";
          const passwordSignup = stagingPasswordSignupEnabled();
          if (passwordSignup) {
            const current = await accountSession();
            if (current.status === 200) return failure("invalid_input", 409, "activeSession");
            if (current.status !== 401) return unavailable();
          }
          if (!await waitForStagingApi()) return unavailable();
          const result = await startEnrolment(role, {
            email, password: fields.password, full_name: fields.fullName,
          }, passwordSignup);
          if (result === 429) return failure("rate_limited", 429);
          if (result === 409) return failure("invalid_input", 409, "registrationConflict");
          if (result === 422) return failure("invalid_input", 422);
          if (result !== 202) return unavailable();
          if (passwordSignup) return await passwordLogin(auth, url, email, fields.password, role, false, { role, fullName: fields.fullName });
          return success({ kind: "verification_pending" });
        }
        if (fields.portal) return unavailable();
        const { error } = await auth.signUp({ email, password: fields.password, options: { data: { full_name: fields.fullName } } });
        if (error && !["user_already_exists", "email_exists"].includes(error.code ?? "")) return authFailure(error);
        return success({ kind: "verification_pending" });
      }
      case "resend": {
        if (stagingPasswordSignupEnabled()) return failure("invalid_input", 403);
        const { error } = await auth.resend({ email, type: "signup" });
        if (error && !["user_not_found", "email_already_confirmed"].includes(error.code ?? "")) return authFailure(error);
        return success({ kind: "verification_pending" });
      }
      case "forgot_password": {
        const { error } = await auth.resetPasswordForEmail(email);
        if (error && error.code !== "user_not_found") return authFailure(error);
        return success({ kind: "recovery_requested", destination: "/reset-password" });
      }
      case "verify_email":
      case "reset_password": {
        const reset = fields.intent === "reset_password";
        if (!reset && stagingPasswordSignupEnabled()) return failure("invalid_input", 403);
        const proof = await auth.verifyOtp({ email, token: fields.code.trim(), type: reset ? "recovery" : "signup" });
        if (proof.error) return authFailure(proof.error, true);
        try {
          if (!proof.data.session || !proof.data.user?.email_confirmed_at ||
              proof.data.user.email?.toLowerCase() !== email.toLowerCase() ||
              proof.data.session.user.id !== proof.data.user.id) return unavailable();
          if (reset) {
            const { error } = await auth.updateUser({ password: fields.newPassword });
            if (error) {
              if (error.code === "same_password" || error.code === "weak_password") {
                return failure("invalid_input", 422, "differentPassword");
              }
              return unavailable();
            }
            await clearSessionCookies(url);
            if (actorAccessEnabled()) await clearEnrolment();
            return success({ kind: "password_reset", destination: "/login" });
          }
          if (actorAccessEnabled() && !await completeSignup(proof.data.session.access_token)) return unavailable();
          return success({ kind: "email_verified", destination: "/login" });
        } finally {
          if (proof.data.session) await auth.admin.signOut(proof.data.session.access_token, "local").catch(() => undefined);
        }
      }
      case "login": {
        const actorAccess = actorAccessEnabled();
        if (fields.portal && !actorAccess) return unavailable();
        if (actorAccess) {
          const current = await accountSession();
          if (current.status === 200) return failure("invalid_input", 409, "activeSession");
          if (current.status === 503) return unavailable();
        }
        if (!await waitForStagingApi()) return unavailable();
        return await passwordLogin(auth, url, email, fields.password, fields.portal);
      }
      case "switch_demo_actor": {
        const password = demoPassword(fields.portal);
        if (!password) return unavailable();
        const current = await accountSession();
        if (current.status !== 200) return current.status === 503 ? unavailable() : credentials();
        if (!current.demoActor || current.demoActor === fields.portal) return credentials(403);
        if (switching.has(current.id)) return failure("rate_limited", 429);
        switching.add(current.id);
        try {
          const actor = await actorSnapshot(current.token);
          if (actor.status !== 200 || actor.actor.role !== current.demoActor) return credentials(403);
          try {
            const revoked = await auth.admin.signOut(current.token, "local");
            if (revoked.error) return unavailable();
          } finally {
            await clearSessionCookies(url);
            await clearEnrolment();
          }
          if ((await checkAdmission(current.token)).status !== 401) return unavailable();
          return await passwordLogin(auth, url, `${fields.portal}@demo.example`, password, fields.portal, true);
        } finally {
          switching.delete(current.id);
        }
      }
      case "login_demo_actor": {
        const current = await accountSession();
        if (current.status === 200) return failure("invalid_input", 409, "activeSession");
        if (current.status !== 401) return current.status === 503 ? unavailable() : credentials(403);
        const password = demoPassword(fields.portal);
        if (!password) return unavailable();
        return await passwordLogin(auth, url, `${fields.portal}@demo.example`, password, fields.portal, true);
      }
      case "logout": {
        let acknowledged = false;
        try {
          const client = await createSupabaseServerClient();
          const { data, error } = await client.auth.getSession();
          acknowledged = !error;
          if (data.session) {
            const result = await auth.admin.signOut(data.session.access_token, "local");
            acknowledged = !result.error || (result.error.status === 403 &&
              ["session_not_found", "user_not_found"].includes(result.error.code ?? ""));
          }
        } catch {
          acknowledged = false;
        } finally {
          await clearSessionCookies(url);
          if (actorAccessEnabled()) await clearEnrolment();
        }
        if (!acknowledged) return failure("service_unavailable", 503, "logout");
        return success({ destination: "/login" });
      }
      case "profile": {
        const session = await accountSession();
        if (session.status !== 200) return session.status === 503 ? unavailable() : credentials(session.status);
        const result = await accountApi(session.token, fields.fullName);
        if (result.status === 401 || result.status === 403) return credentials(result.status);
        if (result.status === 422) return failure("invalid_input", 422);
        if (!result.ok) return unavailable();
        const snapshot = await accountSnapshot(session.token, session.id);
        if (snapshot.status !== 200) return snapshot.status === 503 ? unavailable() : credentials(snapshot.status);
        if (!snapshot.account.profile) return unavailable();
        return success({ destination: accountDestination(snapshot.account) });
      }
    }
  } catch {
    return unavailable();
  }
}
