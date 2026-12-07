// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/(application)/settings/business/update/route";

const mocks = vi.hoisted(() => ({
  accountSession: vi.fn(), accountSnapshot: vi.fn(), loadAccount: vi.fn(), updateBusiness: vi.fn(),
}));
vi.mock("@/features/auth/server/account", () => mocks);

const business = {
  name: "கைத்தறி Studio", business_type: "small_business", district_code: "galle",
  business_stage: "selling", primary_craft: "batik", sales_channels: [], market_experience: null, objectives: [],
};
const replacement = { business, expected_revision: 3 };
const profile = { id: "fixture-owner" };
const submit = (body: unknown = replacement, origin = "http://localhost:3000") => PUT(new Request(
  "http://localhost:3000/settings/business/update",
  { method: "PUT", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) },
));
const snapshot = (revision: number, name = business.name) => ({
  status: 200, account: { profile, business: { ...business, name, revision, id: "private-id", created_at: "server-owned" } },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.accountSession.mockResolvedValue({ status: 200, id: profile.id, token: "fixture-bearer" });
});

it.each([401, 403, 503])("denies update before forwarding if admission returns %s", async (status) => {
  mocks.accountSession.mockResolvedValue({ status });
  expect((await submit()).status).toBe(status);
  expect(mocks.updateBusiness).not.toHaveBeenCalled();
});

it("rejects foreign origins, oversized requests, and malformed or immutable input", async () => {
  expect((await submit(replacement, "https://example.test")).status).toBe(403);
  expect(mocks.accountSession).not.toHaveBeenCalled();
  for (const payload of [
    { ...replacement, owner_profile_id: "untrusted" },
    { ...replacement, business: { ...business, revision: 3 } },
    { ...replacement, business: { ...business, name: "x".repeat(9000) } },
    { ...replacement, business: { ...business, business_type: "unknown" } },
    { ...replacement, business: { ...business, objectives: ["build_portfolio", "grow_local_sales", "improve_pricing", "find_export_markets"] } },
    { ...replacement, expected_revision: "3" },
  ]) expect((await submit(payload)).status).toBe(422);
  expect(mocks.updateBusiness).not.toHaveBeenCalled();
});

it.each([3, 4])("returns a private, confirmed equivalent or changed save at revision %i", async (revision) => {
  mocks.updateBusiness.mockResolvedValue(new Response(null, { status: 200 }));
  mocks.accountSnapshot.mockResolvedValue(snapshot(revision));
  const response = await submit();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ status: "saved", current: { business, revision } });
  expect(mocks.updateBusiness).toHaveBeenCalledExactlyOnceWith("fixture-bearer", replacement);
  expect(mocks.accountSnapshot).toHaveBeenCalledExactlyOnceWith("fixture-bearer", profile.id);
});

it("recognizes a lost response and an equivalent conflict only after authoritative reconciliation", async () => {
  mocks.updateBusiness.mockRejectedValueOnce(new Error("sanitized"));
  mocks.updateBusiness.mockResolvedValueOnce(new Response(null, { status: 409 }));
  mocks.accountSnapshot.mockResolvedValue(snapshot(4));
  for (let count = 0; count < 2; count++) {
    expect(await (await submit()).json()).toEqual({ status: "saved", current: { business, revision: 4 } });
  }
});

it("reports a newer different value as a conflict and never retries the write", async () => {
  mocks.updateBusiness.mockResolvedValue(new Response(null, { status: 409 }));
  mocks.accountSnapshot.mockResolvedValue(snapshot(4, "Other edit"));
  const response = await submit();
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ status: "error", code: "BUSINESS_VERSION_CONFLICT" });
  expect(mocks.updateBusiness).toHaveBeenCalledTimes(1);
});

it("does not report success when an authoritative read is unavailable", async () => {
  mocks.updateBusiness.mockResolvedValue(new Response(null, { status: 200 }));
  mocks.accountSnapshot.mockResolvedValue({ status: 503 });
  expect(await (await submit()).json()).toEqual({ status: "error", code: "SERVICE_UNAVAILABLE", uncertain: true });
});

it("reads the latest business for the admitted owner without exposing internal fields", async () => {
  mocks.loadAccount.mockResolvedValue(snapshot(4));
  expect(await (await GET()).json()).toEqual({ status: "saved", current: { business, revision: 4 } });
  mocks.loadAccount.mockResolvedValue({ status: 401 });
  expect((await GET()).status).toBe(401);
});
