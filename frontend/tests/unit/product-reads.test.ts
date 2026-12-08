import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/api/products/[productId]/images/[imageId]/route";
import { accountSession, accountSnapshot } from "@/features/auth/server/account";
import { loadProduct, loadProductAccess, loadProducts } from "@/features/products/server/product-read";
import { normalizeProductQuery } from "@/features/products/product-contract";
import { serverAuthFetch } from "@/lib/supabase/server";

vi.mock("@/features/auth/server/account", () => ({ accountSession: vi.fn(), accountSnapshot: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ serverAuthFetch: vi.fn() }));

const id = "d700f0c5-13bb-456c-8b75-3827e802e389";
const imageId = "849b1fbb-be69-4616-872c-f0ef9f4eb710";
const session = vi.mocked(accountSession);
const snapshot = vi.mocked(accountSnapshot);
const upstream = vi.mocked(serverAuthFetch);
const profile = { id, full_name: "Synthetic owner" };
const business = { id } as NonNullable<Extract<Awaited<ReturnType<typeof accountSnapshot>>, {status: 200}>["account"]["business"]>;
function setAccount(completed: "no-profile" | "no-business" | "ready" = "ready") {
  session.mockResolvedValue({ status: 200, token: "test-bearer", id });
  snapshot.mockResolvedValue({
    status: 200, account: { id, profile: completed === "no-profile" ? null : profile,
      business: completed === "ready" ? business : null, onboarding_status: completed === "ready" ? "complete" : "not_started" },
  });
}
function getImage(product = id) {
  return GET(new Request("http://localhost/api/products"), { params: Promise.resolve({ productId: product, imageId }) });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CEYLON_LOCAL_AUTH", "1");
  vi.stubEnv("CEYLON_API_ORIGIN", "http://127.0.0.1:8000");
});
afterEach(() => vi.unstubAllEnvs());

it.each([401, 403] as const)("rejects an inadmissible session with %s before reading account data", async (status) => {
  session.mockResolvedValue({ status });
  expect(await loadProductAccess()).toEqual({ kind: "redirect", to: "/login" });
  expect(snapshot).not.toHaveBeenCalled();
  expect((await getImage()).status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
});

it("derives account destinations and outage from the authoritative snapshot", async () => {
  setAccount("no-profile");
  expect(await loadProductAccess()).toEqual({ kind: "redirect", to: "/account" });
  setAccount("no-business");
  expect(await loadProductAccess()).toEqual({ kind: "redirect", to: "/onboarding" });
  expect((await getImage()).status).toBe(404);
  snapshot.mockResolvedValue({ status: 503 });
  expect(await loadProductAccess()).toEqual({ kind: "unavailable" });
  expect((await getImage()).status).toBe(503);
  expect(upstream).not.toHaveBeenCalled();
});

it("validates IDs and maps upstream validation, malformed data and outage separately", async () => {
  expect(await loadProduct("test-bearer", "../private")).toEqual({ kind: "missing" });
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockResolvedValueOnce(Response.json({}, { status: 422 })).mockResolvedValueOnce(Response.json({ items: [] }));
  expect(await loadProducts("test-bearer", normalizeProductQuery({ cursor: "valid" }))).toEqual({ kind: "invalid" });
  expect(await loadProducts("test-bearer", normalizeProductQuery({}))).toEqual({ kind: "unavailable" });
  upstream.mockRejectedValueOnce(new Error("network failure"));
  expect(await loadProduct("test-bearer", id)).toEqual({ kind: "unavailable" });
});

it("forwards only verified WebP bytes and strips upstream response headers", async () => {
  setAccount();
  const data = new Uint8Array(20);
  data.set(new TextEncoder().encode("RIFF"));
  data.set(new TextEncoder().encode("WEBP"), 8);
  new DataView(data.buffer).setUint32(4, 12, true);
  upstream.mockResolvedValueOnce(new Response(data, { headers: {
    "Content-Type": "image/webp", "Content-Length": "20", "X-Internal": "storage key",
  } }));
  const result = await getImage();
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toBe("private, no-store");
  expect(result.headers.get("x-content-type-options")).toBe("nosniff");
  expect(result.headers.get("x-internal")).toBeNull();
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(data);
  expect(upstream).toHaveBeenCalledWith("http://127.0.0.1:8000/me/products/" + id + "/images/" + imageId,
    { headers: { Authorization: "Bearer test-bearer" } });
});

it("keeps foreign images and invalid or unexpected upstream content private", async () => {
  setAccount();
  expect((await getImage("%2f..")).status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockResolvedValueOnce(Response.json({ secret: "hidden" }, { status: 404 }))
    .mockResolvedValueOnce(new Response("invalid", { headers: { "Content-Type": "image/webp", "Content-Length": "20" } }));
  const missing = await getImage();
  expect(missing.status).toBe(404);
  expect(missing.headers.get("cache-control")).toBe("private, no-store");
  expect(await missing.text()).toBe("");
  expect((await getImage()).status).toBe(503);
});
