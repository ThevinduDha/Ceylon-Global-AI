import { beforeEach, describe, expect, it, vi } from "vitest";

import { costInputs, operations, scopeQuery, type Operation } from "@/features/market-intelligence/contract";
import { forwardMarket } from "@/features/market-intelligence/server/market-api";
import { availability, gaps, matches, pricing, scope } from "../fixtures/market-intelligence";
import { productId } from "../fixtures/product-studio";

const access = vi.hoisted(() => vi.fn());
const upstream = vi.fn<typeof fetch>();
vi.mock("@/features/products/server/product-read", () => ({
  loadProductAccess: access,
  localProductUrl: (path: string) => "http://127.0.0.1:8000" + path,
}));

const browser = "http://localhost:3000";
const path = browser + "/api/products/" + productId + "/market-intelligence/";
const responses = { availability, gaps, matches, pricing };

function request(operation: Operation, body = scope, origin = browser) {
  return operation === "availability"
    ? new Request(path + operation + "?" + scopeQuery(body))
    : new Request(path + operation, { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.stubGlobal("fetch", upstream);
  upstream.mockReset();
  access.mockReset().mockResolvedValue({ kind: "ready", token: "fixture-server-token", name: "Owner" });
});

describe("protected market operations", () => {
  it.each(Object.keys(operations) as Operation[])("forwards only the fixed %s route and strips extra fields", async (operation) => {
    upstream.mockResolvedValueOnce(Response.json({ ...responses[operation](scope), private_payload: "discard" }));
    const response = await forwardMarket(request(operation), productId, operation);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).not.toHaveProperty("private_payload");
    expect(upstream).toHaveBeenCalledExactlyOnceWith(
      "http://127.0.0.1:8000/me/products/" + productId + "/market-intelligence/" + operation +
        (operation === "availability" ? "?" + scopeQuery(scope) : ""),
      expect.objectContaining({ method: operations[operation].method, cache: "no-store", redirect: "error",
        headers: expect.objectContaining({ Authorization: "Bearer fixture-server-token" }) }),
    );
  });

  it("blocks unknown operations, wrong methods, foreign origins and duplicate parameters", async () => {
    expect((await forwardMarket(request("availability"), productId, "constructor")).status).toBe(404);
    const method = await forwardMarket(new Request(path + "matches"), productId, "matches");
    expect(method.status).toBe(405);
    expect(method.headers.get("Allow")).toBe("POST");
    expect((await forwardMarket(request("matches", scope, "http://127.0.0.1:3000"), productId, "matches")).status).toBe(403);
    expect((await forwardMarket(new Request(path + "availability?" + scopeQuery(scope) + "&currency=LKR"), productId, "availability")).status).toBe(422);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("requires admission and forwards only a safe owner or revision error code", async () => {
    access.mockResolvedValueOnce({ kind: "redirect", to: "/login" });
    expect((await forwardMarket(request("availability"), productId, "availability")).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
    upstream.mockResolvedValueOnce(Response.json({ error: { code: "RESOURCE_NOT_FOUND", message: "private" } }, { status: 404 }));
    const foreign = await forwardMarket(request("matches"), productId, "matches");
    expect(foreign.status).toBe(404);
    expect(await foreign.json()).toEqual({ error: { code: "RESOURCE_NOT_FOUND" } });
    upstream.mockResolvedValueOnce(Response.json({ error: { code: "PRODUCT_VERSION_CONFLICT", message: "private" } }, { status: 409 }));
    const stale = await forwardMarket(request("matches"), productId, "matches");
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: { code: "PRODUCT_VERSION_CONFLICT" } });
  });

  it("rejects successful replies from another revision or evidence mode", async () => {
    upstream.mockResolvedValueOnce(Response.json(availability({ ...scope, expected_revision: 4 })));
    expect((await forwardMarket(request("availability"), productId, "availability")).status).toBe(503);
    const demo = { ...scope, evidence_mode: "synthetic_demo" as const };
    const result = matches(demo);
    result.groups[0].items[0].evidence_mode = "observed";
    upstream.mockResolvedValueOnce(Response.json(result));
    expect((await forwardMarket(request("matches", demo), productId, "matches")).status).toBe(503);
  });

  it("accepts supported scope currencies and rejects unbounded or unknown request input", async () => {
    const crossCurrency = { ...scope, currency: "LKR" as const };
    upstream.mockResolvedValueOnce(Response.json(availability(crossCurrency)));
    expect((await forwardMarket(request("availability", crossCurrency), productId, "availability")).status).toBe(200);
    expect((await forwardMarket(request("matches", { ...scope, debris: true } as typeof scope), productId, "matches")).status).toBe(422);
    const large = new Request(path + "pricing", { method: "POST",
      headers: { origin: browser, "Content-Type": "application/json" }, body: JSON.stringify(" ".repeat(33 * 1024)) });
    expect((await forwardMarket(large, productId, "pricing")).status).toBe(413);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});

it("preserves decimal strings, zero, and the exact fee-plus-margin bound", () => {
  const input = { currency: "USD", offer_basis: "each", production: { state: "known", amount: "0.00" },
    seller_shipping: { state: "not_applicable" }, percentage_fee_rate: "0.99999998",
    target: { kind: "margin_on_price", rate: "0.00000001" } };
  expect(costInputs.parse(input)).toEqual(input);
  expect(costInputs.safeParse({ ...input, percentage_fee_rate: "0.99999999" }).success).toBe(false);
  expect(costInputs.safeParse({ ...input, production: { state: "known", amount: 0 } }).success).toBe(false);
});
