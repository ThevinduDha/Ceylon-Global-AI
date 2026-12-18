import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiUrl, appOrigin, stagingConfig, stagingFetch } from "@/lib/staging/runtime";
import { serverAuthFetch } from "@/lib/supabase/server";

const web = "https://preview.example.test";
const api = "https://api.example.test";
const supabase = "https://abcdefghijklmnopqrst.supabase.co";
const gatewayKey = "a".repeat(32);

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CEYLON_HOSTED_STAGING", "true");
  vi.stubEnv("CEYLON_STAGING_PROJECT_REF", "abcdefghijklmnopqrst");
  vi.stubEnv("CEYLON_STAGING_WEB_ORIGIN", web);
  vi.stubEnv("CEYLON_API_ORIGIN", api);
  vi.stubEnv("CEYLON_STAGING_GATEWAY_KEY", gatewayKey);
  vi.stubEnv("CEYLON_ACTOR_ENROLMENT_KEY", "b".repeat(32));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabase);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_fixture");
  vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("uses the canonical web origin and sends the gateway key only to the API", async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetchMock);
  expect(appOrigin(new Request("http://untrusted.example.test"))).toBe(web);
  await stagingFetch(apiUrl("/me"), { headers: { Authorization: "Bearer fixture" } });
  await stagingFetch(supabase + "/auth/v1/user");
  const [destination, init] = fetchMock.mock.calls[0];
  expect(destination).toBe(api + "/me");
  expect(new Headers(init?.headers).get("X-Ceylon-Staging-Key")).toBe(gatewayKey);
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture");
  expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
  expect(fetchMock).toHaveBeenNthCalledWith(2, supabase + "/auth/v1/user", undefined);
  expect(() => apiUrl("//other.example.test/me")).toThrow();
});

it.each([
  ["NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1"],
  ["NEXT_PUBLIC_SUPABASE_URL", "https://another-project.supabase.co"],
  ["CEYLON_API_ORIGIN", "http://127.0.0.1:8000"],
  ["CEYLON_API_ORIGIN", supabase],
  ["CEYLON_STAGING_GATEWAY_KEY", "b".repeat(32)],
])("rejects invalid staging configuration for %s", (name, value) => {
  vi.stubEnv(name, value);
  expect(() => stagingConfig()).toThrow();
});

it("keeps local development restricted to its API loopback origin", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("CEYLON_HOSTED_STAGING", "false");
  vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1");
  expect(() => apiUrl("/me")).toThrow();
  vi.stubEnv("CEYLON_API_ORIGIN", "http://127.0.0.1:8000");
  expect(apiUrl("/me")).toBe("http://127.0.0.1:8000/me");
});

it("allows the free hosted API to wake without extending Supabase or local deadlines", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response()));
  const timeout = vi.spyOn(AbortSignal, "timeout");
  try {
    await serverAuthFetch(api + "/auth/enrol/artisan/password");
    await serverAuthFetch(supabase + "/auth/v1/user");
    vi.stubEnv("CEYLON_HOSTED_STAGING", "false");
    await serverAuthFetch("http://127.0.0.1:8000/me");
    expect(timeout.mock.calls).toEqual([[75_000], [4000], [4000]]);
  } finally {
    timeout.mockRestore();
  }
});
