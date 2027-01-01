// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/marketplace/route";
import { GET } from "@/app/api/marketplace/report/route";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const { session, api, data, pdf } = vi.hoisted(() => ({ session: vi.fn(), api: vi.fn(), data: vi.fn(), pdf: vi.fn() }));
vi.mock("@/features/auth/server/account", () => ({ accountSession: session }));
vi.mock("@/features/marketplace/server", () => ({ marketplaceApi: api, marketplaceData: data }));
vi.mock("@/features/reports/pdf", () => ({ generatePdf: pdf }));
const reference = "98000000-0000-4000-8000-000000000001";
const request = (origin = "http://localhost:3000", id = reference) => new Request(`http://localhost:3000/api/marketplace?action=simulate&id=${id}`, {
  method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ outcome: "success" }),
});

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ status: 200, token: "fictional" });
  api.mockResolvedValue(Response.json({ saved: true }));
  pdf.mockResolvedValue({ bytes: new Uint8Array([37, 80, 68, 70]), filename: "fixture.pdf" });
});

it("rejects foreign origins before session lookup or mutation", async () => {
  expect((await POST(request("https://example.test"))).status).toBe(403);
  expect(session).not.toHaveBeenCalled();
  expect(api).not.toHaveBeenCalled();
});

it.each([401, 403])("requires an admitted session (%i)", async status => {
  session.mockResolvedValue({ status });
  expect((await POST(request())).status).toBe(status);
  expect(api).not.toHaveBeenCalled();
});

it("forwards only the selected order path and uses a private response", async () => {
  expect((await POST(request(undefined, "invalid"))).status).toBe(404);
  expect(api).not.toHaveBeenCalled();
  const response = await POST(request());
  expect(api).toHaveBeenCalledWith(`/me/buyer/marketplace/orders/${reference}/simulation`, "fictional", "POST", JSON.stringify({ outcome: "success" }));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

it.each([["en", en], ["si", si], ["ta", ta]] as const)("marks simulated PDF confirmations explicitly in %s", async (locale, messages) => {
  data.mockResolvedValue({ orders: [{ reference, payment_mode: "simulation", total: "2500.00", unit_price: "1250.00",
    currency: "LKR", quantity: 2, payment_status: "verified", order_status: "placed",
    snapshot: { business_name: "Fictional workshop", name: "Fictional batik" } }] });
  const response = await GET(new Request(`http://localhost:3000/api/marketplace/report?reference=${reference}&locale=${locale}`));
  expect(response.status).toBe(200);
  expect(pdf).toHaveBeenCalledWith(expect.objectContaining({ subtitle: messages.Marketplace.simulationNotice,
    notes: expect.arrayContaining([messages.Marketplace.simulationNotice]) }), expect.any(Object));
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
