import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reports/route";
import { product } from "../fixtures/product-studio";

const { session, snapshot, access, load, image, render } = vi.hoisted(() => ({
  session: vi.fn(), snapshot: vi.fn(), access: vi.fn(), load: vi.fn(), image: vi.fn(), render: vi.fn(),
}));
vi.mock("@/features/auth/server/account", () => ({ accountSession: session, accountSnapshot: snapshot }));
vi.mock("@/features/auth/server/actor", () => ({ workspaceAccess: access }));
vi.mock("@/features/products/server/product-read", () => ({ loadProduct: load, loadProductImage: image }));
vi.mock("@/features/reports/pdf", () => ({ generatePdf: render }));

const url = "http://localhost:3000/api/reports";
const report = { kind: "data-quality", locale: "en", title: "Fixture", subtitle: "Fixture", metrics: [], sections: [], notes: [] };
const pricing = { ...report, kind: "pricing", productId: product.id, productRevision: product.revision };
const request = (data: object, origin = "http://localhost:3000") => new Request(url, {
  method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(data),
});

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ status: 200, token: "fictional", id: "fixture" });
  access.mockResolvedValue(200);
  snapshot.mockResolvedValue({ status: 200, account: { business: { name: "Fictional atelier", revision: 1 } } });
  load.mockResolvedValue({ kind: "ready", data: product });
  image.mockResolvedValue({ status: 200, bytes: new Uint8Array([1, 2]) });
  render.mockResolvedValue({ bytes: new Uint8Array([37, 80, 68, 70]), filename: "fixture.pdf" });
});

it("rejects cross-origin and anonymous requests before rendering", async () => {
  expect((await POST(request(report, "https://example.com"))).status).toBe(403);
  session.mockResolvedValue({ status: 401 });
  expect((await POST(request(report))).status).toBe(401);
  expect(render).not.toHaveBeenCalled();
});

it("requires operator access for a data quality report", async () => {
  access.mockResolvedValue(403);
  expect((await POST(request(report))).status).toBe(403);
  expect(render).not.toHaveBeenCalled();
});

it("requires an owned and current product before retrieving protected images", async () => {
  load.mockResolvedValueOnce({ kind: "missing" });
  expect((await POST(request(pricing))).status).toBe(404);
  expect((await POST(request({ ...pricing, productRevision: product.revision - 1 }))).status).toBe(409);
  expect(image).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();
});

it("returns a private attachment and uses only the authorized product photo", async () => {
  const response = await POST(request(pricing));
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(image).toHaveBeenCalledWith("fictional", product.id, product.primary_image!.id);
  expect(render).toHaveBeenCalledWith(expect.objectContaining({ productId: product.id }),
    expect.objectContaining({ business: "Fictional atelier", image: new Uint8Array([1, 2]) }));
});
