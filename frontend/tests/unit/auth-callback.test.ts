// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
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
vi.mock("@/features/auth/server/account", () => ({ accountApi: vi.fn(), accountSession: vi.fn() }));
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
