// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/(application)/onboarding/complete/route";

const { session, snapshot, complete } = vi.hoisted(() => ({ session: vi.fn(), snapshot: vi.fn(), complete: vi.fn() }));
vi.mock("@/features/auth/server/account", () => ({
  accountSession: session, accountSnapshot: snapshot, completeBusiness: complete,
}));

const input = {
  name: "Sample", business_type: "small_business", district_code: "galle", business_stage: "selling",
  primary_craft: "batik", sales_channels: [], objectives: [], market_experience: null,
};
const saved = {
  ...input, id: "22b2bee8-5564-4887-8969-11b4fa46da42", province_code: "southern",
  created_at: "2026-12-07T12:30:00Z", onboarding_completed_at: "2026-12-07T12:30:00Z",
  updated_at: "2026-12-07T12:30:00Z", revision: 1,
};
const request = (body: unknown = input, origin = "http://localhost:3000") => new Request(
  "http://localhost:3000/onboarding/complete",
  { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) },
);
beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ status: 200, id: "verified-id", token: "server-only" });
});

it.each([200, 201])("confirms a successful %i with the verified account snapshot", async (status) => {
  complete.mockResolvedValue(Response.json(saved, { status }));
  snapshot.mockResolvedValue({ status: 200, account: { business: saved } });
  const response = await POST(request());
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ status: "complete" });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(snapshot).toHaveBeenCalledWith("server-only", "verified-id");
  expect(complete).toHaveBeenCalledWith("server-only", input);
});

it.each([401, 403, 503])("does not write for failed session admission %i", async (status) => {
  session.mockResolvedValue({ status });
  expect((await POST(request())).status).toBe(status);
  expect(complete).not.toHaveBeenCalled();
});

it("rejects a foreign origin, oversized body and server-owned fields", async () => {
  expect((await POST(request(input, "https://example.test"))).status).toBe(403);
  expect(session).not.toHaveBeenCalled();
  expect((await POST(request({ ...input, name: "x".repeat(9000) }))).status).toBe(422);
  expect((await POST(request({ ...input, owner_profile_id: "extra" }))).status).toBe(422);
  expect(complete).not.toHaveBeenCalled();
});

it.each(["PROFILE_REQUIRED", "ONBOARDING_ALREADY_COMPLETE"])("maps conflict %s without raw API messages", async (code) => {
  complete.mockResolvedValue(Response.json({ error: { code, message: "raw" } }, { status: 409 }));
  expect(await (await POST(request())).json()).toEqual({ status: "error", code });
});

it("reconciles a lost write response with the matching committed business", async () => {
  complete.mockRejectedValue(new Error("unknown outcome"));
  snapshot.mockResolvedValue({ status: 200, account: { business: saved } });
  expect(await (await POST(request())).json()).toEqual({ status: "complete" });
});

it("keeps an unconfirmed save eligible only for a same-payload retry", async () => {
  complete.mockResolvedValue(Response.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 }));
  snapshot.mockResolvedValue({ status: 200, account: { profile: {}, business: null } });
  expect(await (await POST(request())).json()).toEqual({ status: "error", code: "INTERNAL_ERROR", uncertain: true });
});
