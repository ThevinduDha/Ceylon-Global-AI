// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  admin: { signOut: vi.fn() },
}));
const ssr = vi.hoisted(() => vi.fn());
const enrolmentCookies = vi.hoisted(() => new Map<string, string>());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: provider }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: ssr,
  authCookieOptions: () => ({ name: "fixture-session", path: "/" }),
  serverAuthFetch: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [], get: (name: string) => enrolmentCookies.has(name) ? { value: enrolmentCookies.get(name) } : undefined,
    set: (name: string, value: string) => enrolmentCookies.set(name, value),
  }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("@/features/auth/server/admission", () => ({ checkAdmission: vi.fn() }));
vi.mock("@/features/auth/server/account", () => ({ accountApi: vi.fn(), accountSession: vi.fn(), accountSnapshot: vi.fn() }));
import { accountApi, accountSession, accountSnapshot } from "@/features/auth/server/account";
import { checkAdmission } from "@/features/auth/server/admission";
import { serverAuthFetch } from "@/lib/supabase/server";
import type { AccountSnapshot } from "@/features/business/onboarding-contract";
import { POST } from "@/app/auth/callback/route";
import { LiveCodeAuth } from "@/features/auth/components/live-code-auth";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

function submit(fields: object, origin = "http://localhost:3000") {
  return POST(new Request("http://localhost:3000/auth/callback", {
    method: "POST",
    headers: { Origin: origin, Host: "localhost:3000", "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  }));
}

describe.each(["hosted", "local"] as const)("%s password registration", mode => {
  const origin = mode === "hosted" ? "https://staging.example.test" : "http://localhost:3000";
  const apiOrigin = mode === "hosted" ? "https://api.example.test" : "http://127.0.0.1:8000";
  const id = "fixture-user";
  const token = "fixture-bearer";
  const register = { intent: "register", fullName: "Fictional demo user", email: "demo@example.test", password: "fixture password", confirmPassword: "fixture password" };
  beforeEach(() => {
    vi.resetAllMocks();
    enrolmentCookies.clear();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CEYLON_HOSTED_STAGING", "true");
    vi.stubEnv("CEYLON_STAGING_PASSWORD_SIGNUP", "true");
    vi.stubEnv("CEYLON_STAGING_PROJECT_REF", "abcdefghijklmnopqrst");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnopqrst.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "0");
    vi.stubEnv("CEYLON_STAGING_WEB_ORIGIN", origin);
    vi.stubEnv("CEYLON_API_ORIGIN", apiOrigin);
    if (mode === "local") {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("CEYLON_HOSTED_STAGING", "false");
      vi.stubEnv("CEYLON_STAGING_PASSWORD_SIGNUP", "false");
      vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1");
      vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_URL", "http://127.0.0.1:54321");
      vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
      vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "true");
      vi.stubEnv("CEYLON_LOCAL_PASSWORD_SIGNUP", "true");
    }
    vi.stubEnv("CEYLON_STAGING_GATEWAY_KEY", "a".repeat(32));
    vi.stubEnv("CEYLON_ACTOR_ENROLMENT_KEY", "b".repeat(32));
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () =>
      Response.json({ status: "ok", service: "ceylon-global-ai-api" })));
    vi.mocked(accountSession).mockResolvedValue({ status: 401 });
    vi.mocked(checkAdmission).mockResolvedValue({ status: 200, id });
    provider.signInWithPassword.mockResolvedValue({ data: { session: { access_token: token, refresh_token: "fixture-refresh" } }, error: null });
    provider.admin.signOut.mockResolvedValue({ error: null });
    ssr.mockResolvedValue({ auth: { setSession: vi.fn().mockResolvedValue({ data: { session: { access_token: token }, user: { id } }, error: null }) } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["artisan", "buyer"] as const)("creates %s account, proves password, assigns actor and redirects", async role => {
    const destination = role === "artisan" ? "/dashboard" : "/buyer/dashboard";
    vi.mocked(serverAuthFetch).mockResolvedValueOnce(Response.json({ continuation: "a".repeat(64) }, { status: 202 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ role, account_state: "active", destination }));
    vi.mocked(accountApi).mockResolvedValue(new Response(null, { status: 201 }));
    vi.mocked(accountSnapshot).mockResolvedValue({ status: 200, account: { id, profile: { id, full_name: register.fullName } as AccountSnapshot["profile"], business: null, onboarding_status: "not_started" } });
    const response = await submit({ ...register, portal: role }, origin);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: { kind: "authenticated", destination: role === "artisan" ? "/onboarding" : "/buyer/dashboard" } });
    expect(vi.mocked(serverAuthFetch).mock.calls[0][0]).toBe(`${apiOrigin}/auth/enrol/${role}/password`);
    expect(vi.mocked(serverAuthFetch).mock.calls[1][0]).toBe(apiOrigin + "/auth/enrol/complete-password");
    expect(provider.signInWithPassword).toHaveBeenCalledExactlyOnceWith({ email: register.email, password: register.password });
    expect(provider.verifyOtp).not.toHaveBeenCalled();
    expect(accountApi).toHaveBeenCalledTimes(role === "artisan" ? 1 : 0);
  });

  it("rejects duplicate registration and public Operator enrollment", async () => {
    vi.mocked(serverAuthFetch).mockResolvedValueOnce(new Response(null, { status: 409 }));
    const response = await submit({ ...register, portal: "buyer" }, origin);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ formError: { detail: "registrationConflict" } });
    expect(provider.signInWithPassword).not.toHaveBeenCalled();
    expect((await submit({ ...register, portal: "operator" }, origin)).status).toBe(422);
    expect((await submit({ ...register, confirmPassword: "different password" }, origin)).status).toBe(422);
  });

  it.skipIf(mode === "local")("does not submit registration or passwords when the staging API is unavailable", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 404 }));
    expect((await submit({ ...register, portal: "buyer" }, origin)).status).toBe(503);
    expect((await submit({ intent: "login", email: register.email, password: register.password, portal: "operator" }, origin)).status).toBe(503);
    expect(serverAuthFetch).not.toHaveBeenCalled();
    expect(provider.signInWithPassword).not.toHaveBeenCalled();
    expect(enrolmentCookies.size).toBe(0);
  });

  it("leaves existing Operator password login and OTP recovery intact", async () => {
    vi.mocked(serverAuthFetch).mockResolvedValueOnce(Response.json({ role: "operator", account_state: "active", destination: "/operator/dashboard" }));
    expect((await submit({ intent: "login", email: register.email, password: register.password, portal: "operator" }, origin)).status).toBe(200);
    const user = { id, email: register.email, email_confirmed_at: "confirmed" };
    provider.verifyOtp.mockResolvedValue({ data: { user, session: { user, access_token: token } }, error: null });
    provider.updateUser.mockResolvedValue({ error: null });
    expect((await submit({ intent: "verify_email", email: register.email, code: "001204" }, origin)).status).toBe(403);
    expect(provider.verifyOtp).not.toHaveBeenCalled();
    expect((await submit({ intent: "reset_password", email: register.email, code: "001204", newPassword: "different password", confirmPassword: "different password" }, origin)).status).toBe(200);
    expect(provider.verifyOtp).toHaveBeenCalledExactlyOnceWith({ email: register.email, token: "001204", type: "recovery" });
  });

  it("does not enable password registration in local mode", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(stagingPasswordSignupEnabled()).toBe(false);
  });
});

describe("local email proof boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "false");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_" + "fixture");
  });

  it("rejects cross-origin requests, caller-selected types and malformed codes", async () => {
    const proof = { intent: "verify_email", email: "artisan@example.test", code: "001204" };
    expect((await submit(proof, "https://other.example")).status).toBe(403);
    expect((await submit({ ...proof, type: "recovery" })).status).toBe(422);
    expect((await submit({ ...proof, code: "1234" })).status).toBe(422);
    expect(provider.verifyOtp).not.toHaveBeenCalled();
  });

  it.each(["verify_email", "reset_password"] as const)(
    "uses an isolated purpose-specific exchange for %s without returning session material",
    async (intent) => {
      const email = "artisan@example.test";
      const user = { id: "test-user", email, email_confirmed_at: "confirmed" };
      provider.verifyOtp.mockResolvedValue({ data: { user, session: { user, access_token: "fixture-bearer" } }, error: null });
      provider.updateUser.mockResolvedValue({ error: null });
      provider.admin.signOut.mockResolvedValue({ error: null });
      const recovery = intent === "reset_password";
      const change = recovery ? { newPassword: "fixture password", confirmPassword: "fixture password" } : {};
      const response = await submit({ intent, email, code: "001204", ...change });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("set-cookie")).toBeNull();
      const body = await response.text();
      expect(body).not.toContain("fixture-bearer");
      expect(JSON.parse(body).result.destination).toBe("/login");
      expect(provider.verifyOtp).toHaveBeenCalledWith({ email, token: "001204", type: recovery ? "recovery" : "signup" });
      expect(provider.updateUser).toHaveBeenCalledTimes(recovery ? 1 : 0);
      expect(provider.admin.signOut).toHaveBeenCalledWith("fixture-bearer", "local");
      expect(ssr).not.toHaveBeenCalled();
    },
  );
});

describe("authoritative workspace handoff", () => {
  const id = "fixture-user";
  const token = "fixture-bearer";
  const profile = { id, full_name: "Synthetic artisan" };
  const signIn = { intent: "login", email: "artisan@example.test", password: "fixture password" };
  const states = [
    [{ id, profile: null, business: null, onboarding_status: "not_started" }, "/account"],
    [{ id, profile, business: null, onboarding_status: "not_started" }, "/onboarding"],
    [{ id, profile, business: { name: "Synthetic business" } as AccountSnapshot["business"], onboarding_status: "complete" }, "/dashboard"],
  ] as const;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "false");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_" + "fixture");
    provider.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: token, refresh_token: "fixture-refresh" } }, error: null,
    });
    provider.admin.signOut.mockResolvedValue({ error: null });
    vi.mocked(checkAdmission).mockResolvedValue({ status: 200, id });
    ssr.mockResolvedValue({ auth: { setSession: vi.fn().mockResolvedValue({
      data: { session: { access_token: token }, user: { id } }, error: null,
    }) } });
  });

  it.each(states)("routes fresh password login from the authoritative account state", async (account, destination) => {
    vi.mocked(accountSnapshot).mockResolvedValue({ status: 200, account });
    const response = await submit(signIn);
    expect(response.status).toBe(200);
    expect((await response.json()).result.destination).toBe(destination);
    expect(accountSnapshot).toHaveBeenCalledExactlyOnceWith(token, id);
    expect(provider.admin.signOut).not.toHaveBeenCalled();
  });

  it("denies an ineligible fresh session before looking up business data", async () => {
    vi.mocked(checkAdmission).mockResolvedValue({ status: 403 });
    expect((await submit(signIn)).status).toBe(403);
    expect(accountSnapshot).not.toHaveBeenCalled();
    expect(ssr).not.toHaveBeenCalled();
    expect(provider.admin.signOut).toHaveBeenCalledWith(token, "local");
  });

  it.each(["buyer", "operator"] as const)("resolves a verified %s without calling the Artisan API", async (role) => {
    vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "true");
    vi.stubEnv("CEYLON_API_ORIGIN", "http://127.0.0.1:8000");
    vi.mocked(accountSession).mockResolvedValue({ status: 401 });
    const destination = `/${role}/dashboard`;
    vi.mocked(serverAuthFetch).mockResolvedValue(Response.json({ role, account_state: "active", destination }));
    const response = await submit({ ...signIn, portal: role });
    expect(response.status).toBe(200);
    expect((await response.json()).result.destination).toBe(destination);
    expect(accountSnapshot).not.toHaveBeenCalled();
    expect(provider.admin.signOut).not.toHaveBeenCalled();
  });

  it("revokes an uncommitted sign-in when the requested portal disagrees with PostgreSQL", async () => {
    vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "true");
    vi.stubEnv("CEYLON_API_ORIGIN", "http://127.0.0.1:8000");
    vi.mocked(accountSession).mockResolvedValue({ status: 401 });
    vi.mocked(serverAuthFetch).mockResolvedValue(
      Response.json({ role: "buyer", account_state: "active", destination: "/buyer/dashboard" }),
    );
    expect((await submit({ ...signIn, portal: "operator" })).status).toBe(403);
    expect(ssr).not.toHaveBeenCalled();
    expect(provider.admin.signOut).toHaveBeenCalledWith(token, "local");
  });

  it("preserves an existing browser session and reports a session conflict before checking a new password", async () => {
    vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "true");
    vi.mocked(accountSession).mockResolvedValue({ status: 200, id, token });
    const response = await submit({ ...signIn, portal: "artisan" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ status: "error", formError: { detail: "activeSession" } });
    expect(provider.signInWithPassword).not.toHaveBeenCalled();
    expect(provider.admin.signOut).not.toHaveBeenCalled();
    expect(ssr).not.toHaveBeenCalled();
  });

  it("fails closed and signs out the uncommitted provider session if GET /me fails", async () => {
    vi.mocked(accountSnapshot).mockResolvedValue({ status: 503 });
    expect((await submit(signIn)).status).toBe(503);
    expect(ssr).not.toHaveBeenCalled();
    expect(provider.admin.signOut).toHaveBeenCalledWith(token, "local");
  });

  it("fails closed during an admission outage without requesting the account snapshot", async () => {
    vi.mocked(checkAdmission).mockResolvedValue({ status: 503 });
    expect((await submit(signIn)).status).toBe(503);
    expect(accountSnapshot).not.toHaveBeenCalled();
    expect(ssr).not.toHaveBeenCalled();
    expect(provider.admin.signOut).toHaveBeenCalledWith(token, "local");
  });

  describe("local demo sessions", () => {
    const change = { intent: "switch_demo_actor", portal: "buyer" };
    const entry = { intent: "login_demo_actor", portal: "buyer" };
    const previous = { status: 200, id: "previous", token: "previous-bearer", demoActor: "artisan" } as const;
    beforeEach(() => {
      vi.stubEnv("CEYLON_LOCAL_ACTOR_ACCESS", "true");
      vi.stubEnv("CEYLON_LOCAL_DEMO_ACCESS", "true");
      vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://127.0.0.1:3000");
      vi.stubEnv("CEYLON_API_ORIGIN", "http://127.0.0.1:8000");
      for (const role of ["ARTISAN", "BUYER", "OPERATOR"]) vi.stubEnv(`CEYLON_DEMO_${role}_PASSWORD`, "fixture only");
      vi.mocked(accountSession).mockResolvedValue(previous);
    });

    function mockActor(role: "artisan" | "buyer") {
      vi.mocked(serverAuthFetch).mockResolvedValueOnce(Response.json({
        role, account_state: "active", destination: role === "artisan" ? "/dashboard" : "/buyer/dashboard",
      }));
    }

    it("enables the code-screen inbox only for the explicitly enabled local demo", async () => {
      expect((await LiveCodeAuth({ screen: "verify" })).props.showMailpit).toBe(true);
      vi.stubEnv("CEYLON_LOCAL_DEMO_ACCESS", "false");
      expect((await LiveCodeAuth({ screen: "verify" })).props.showMailpit).toBe(false);
      vi.stubEnv("CEYLON_LOCAL_DEMO_ACCESS", "true");
      vi.stubEnv("NODE_ENV", "production");
      expect((await LiveCodeAuth({ screen: "reset" })).props.showMailpit).toBe(false);
    });

    it("returns unavailable while disabled, before touching the session", async () => {
      vi.stubEnv("CEYLON_LOCAL_DEMO_ACCESS", "false");
      expect((await submit(change)).status).toBe(404);
      expect((await submit(entry)).status).toBe(404);
      expect(accountSession).not.toHaveBeenCalled();
      expect(provider.admin.signOut).not.toHaveBeenCalled();
    });

    it("keeps the switch unavailable in production and with a non-loopback provider", async () => {
      vi.stubEnv("NODE_ENV", "production");
      expect((await submit(change)).status).toBe(503);
      expect((await submit(entry)).status).toBe(503);
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_LOCAL_SUPABASE_URL", "https://example.test");
      expect((await submit(change)).status).toBe(404);
      expect(accountSession).not.toHaveBeenCalled();
      expect(provider.signInWithPassword).not.toHaveBeenCalled();
    });

    it("rejects demo entry on a listener without an explicit loopback bind", async () => {
      vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://localhost:3000");
      expect((await submit(entry)).status).toBe(404);
      expect(accountSession).not.toHaveBeenCalled();
    });

    it("admits an anonymous browser through the provider and server-assigned demo role", async () => {
      vi.mocked(accountSession).mockResolvedValue({ status: 401 });
      vi.mocked(checkAdmission).mockResolvedValue({ status: 200, id, demoActor: "buyer" });
      mockActor("buyer");
      const response = await submit(entry);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "success", result: { kind: "authenticated", destination: "/buyer/dashboard" } });
      expect(provider.signInWithPassword).toHaveBeenCalledExactlyOnceWith({ email: "buyer@demo.example", password: "fixture only" });
      expect(provider.admin.signOut).not.toHaveBeenCalled();
    });

    it("keeps existing browser sessions on the explicit switch path", async () => {
      expect((await submit(entry)).status).toBe(409);
      expect(provider.signInWithPassword).not.toHaveBeenCalled();
      expect(provider.admin.signOut).not.toHaveBeenCalled();
    });

    it("revokes a demo entry rejected by the authoritative actor assignment", async () => {
      vi.mocked(accountSession).mockResolvedValue({ status: 401 });
      vi.mocked(checkAdmission).mockResolvedValue({ status: 200, id, demoActor: "buyer" });
      mockActor("artisan");
      expect((await submit(entry)).status).toBe(403);
      expect(provider.admin.signOut).toHaveBeenCalledExactlyOnceWith(token, "local");
      expect(ssr).not.toHaveBeenCalled();
    });

    it("rejects ordinary accounts and cross-origin requests", async () => {
      vi.mocked(accountSession).mockResolvedValue({ status: 200, id, token });
      expect((await submit(change, "https://other.example")).status).toBe(403);
      expect((await submit(change)).status).toBe(403);
      expect(provider.signInWithPassword).not.toHaveBeenCalled();
    });

    it("opens the target session only after the previous bearer is denied", async () => {
      mockActor("artisan");
      vi.mocked(checkAdmission).mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({ status: 200, id, demoActor: "buyer" });
      mockActor("buyer");
      const response = await submit(change);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "success", result: { kind: "authenticated", destination: "/buyer/dashboard" } });
      expect(provider.admin.signOut).toHaveBeenCalledExactlyOnceWith(previous.token, "local");
      expect(provider.admin.signOut).toHaveBeenCalledBefore(provider.signInWithPassword);
      expect(provider.signInWithPassword).toHaveBeenCalledExactlyOnceWith({ email: "buyer@demo.example", password: "fixture only" });
    });

    it("halts if the previous bearer remains admitted after logout", async () => {
      mockActor("artisan");
      expect((await submit(change)).status).toBe(503);
      expect(provider.signInWithPassword).not.toHaveBeenCalled();
      expect(ssr).not.toHaveBeenCalled();
    });

    it("revokes a newly authenticated identity without the target fixture marker", async () => {
      mockActor("artisan");
      vi.mocked(checkAdmission).mockResolvedValueOnce({ status: 401 });
      expect((await submit(change)).status).toBe(403);
      expect(provider.admin.signOut).toHaveBeenLastCalledWith(token, "local");
      expect(ssr).not.toHaveBeenCalled();
    });
  });

  it.each(states.slice(1))("resolves the next step after saving a display profile", async (account, destination) => {
    vi.mocked(accountSession).mockResolvedValue({ status: 200, id, token });
    vi.mocked(accountApi).mockResolvedValue(new Response(null, { status: 201 }));
    vi.mocked(accountSnapshot).mockResolvedValue({ status: 200, account });
    const response = await submit({ intent: "profile", fullName: "Synthetic artisan" });
    expect(response.status).toBe(200);
    expect((await response.json()).result.destination).toBe(destination);
    expect(accountApi).toHaveBeenCalledExactlyOnceWith(token, "Synthetic artisan");
    expect(accountSnapshot).toHaveBeenCalledExactlyOnceWith(token, id);
  });
});
