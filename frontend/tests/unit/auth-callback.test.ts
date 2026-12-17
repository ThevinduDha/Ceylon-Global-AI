// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  admin: { signOut: vi.fn() },
}));
const ssr = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: provider }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: ssr,
  authCookieOptions: () => ({ name: "fixture-session", path: "/" }),
  serverAuthFetch: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("@/features/auth/server/admission", () => ({ checkAdmission: vi.fn() }));
vi.mock("@/features/auth/server/account", () => ({ accountApi: vi.fn(), accountSession: vi.fn(), accountSnapshot: vi.fn() }));
import { accountApi, accountSession, accountSnapshot } from "@/features/auth/server/account";
import { checkAdmission } from "@/features/auth/server/admission";
import { serverAuthFetch } from "@/lib/supabase/server";
import type { AccountSnapshot } from "@/features/business/onboarding-contract";
import { POST } from "@/app/auth/callback/route";

function submit(fields: object, origin = "http://localhost:3000") {
  return POST(new Request("http://localhost:3000/auth/callback", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  }));
}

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
