// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/products/route";
import { PUT } from "@/app/api/products/[productId]/route";
import { POST as upload } from "@/app/api/products/[productId]/images/route";
import { loadProductAccess } from "@/features/products/server/product-read";
import {
  imageOrderSchema, MAX_IMAGES, MULTIPART_LIMIT, productFormSchema, productFormValues, productInputSchema,
  productLifecycleActions, SOURCE_LIMIT,
} from "@/features/products/product-edit-contract";
import { checkImageFile } from "@/features/products/product-image-file";

vi.mock("@/features/products/server/product-read", () => ({
  loadProductAccess: vi.fn(),
  localProductUrl: (path: string) => "http://127.0.0.1:8000" + path,
}));

const id = "d700f0c5-13bb-456c-8b75-3827e802e389";
const key = "1b6f002d-bcc3-4bfd-872c-dfafc094d320";
const raw = { name: "  துணி · බතික් ", category: "accessory", craft_type: "batik" };
const bff = "http://localhost:3000/api/products";
const ctx = { params: Promise.resolve({ productId: id }) };
const transport = vi.fn();

function request(body: unknown, origin = "http://localhost:3000") {
  return new Request(bff, { method: "POST", headers: {
    "Content-Type": "application/json", Origin: origin, "Idempotency-Key": key,
  }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", transport);
  vi.mocked(loadProductAccess).mockResolvedValue({ kind: "ready", name: "Fixture", token: "unit-test-bearer" });
});

afterEach(() => vi.unstubAllGlobals());

describe("editor contract", () => {
  it("requires the three essentials", () => {
    expect(productFormSchema.safeParse(productFormValues()).error?.issues.map(({ path }) => path[0]))
      .toEqual(["name", "category", "craft_type"]);
  });

  it("normalizes Unicode and preserves exact maximum, zero and unknown as different values", () => {
    const parsed = productFormSchema.parse({ ...productFormValues(), ...raw, currency: "LKR", selling_price: "999999999.99",
      production_cost: "0", lead_time_days: "0" });
    expect(parsed).toMatchObject({ name: "துணி · බතික්", selling_price: "999999999.99", production_cost: "0.00", length: null, lead_time_days: 0 });
    const cleared = productFormSchema.parse({ ...productFormValues(parsed), production_cost: "", selling_price: "", lead_time_days: "" });
    expect(cleared).toMatchObject({ production_cost: null, selling_price: null, currency: null, lead_time_days: null });
    expect(productInputSchema.safeParse({ ...raw, production_cost: 0, currency: "LKR" }).success).toBe(false);
  });

  it("rejects unsupported scales, missing units and invalid whole numbers", () => {
    const base = { ...productFormValues(), ...raw };
    expect(productFormSchema.safeParse({ ...base, length: "12" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, length: "0", dimension_unit: "cm" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, selling_price: "1.001", currency: "USD" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, minimum_order_quantity: "1e2" }).success).toBe(false);
  });

  it("limits lifecycle actions and rejects repeated or excessive image references", () => {
    expect(productLifecycleActions("draft")).toEqual(["active", "archived"]);
    expect(productLifecycleActions("active")).toEqual(["archived"]);
    expect(productLifecycleActions("archived")).toEqual(["draft"]);
    expect(imageOrderSchema.safeParse({ expected_revision: 1, images: [{ image_id: id, alt_text: null }] }).success).toBe(true);
    expect(imageOrderSchema.safeParse({ expected_revision: 1, images: Array(MAX_IMAGES + 1).fill({ image_id: id, alt_text: null }) }).success).toBe(false);
    expect(imageOrderSchema.safeParse({ expected_revision: 1, images: [{ image_id: id }, { image_id: id, alt_text: null }] }).success).toBe(false);
  });

  it("checks file bytes and source size before decoding", async () => {
    const signal = new AbortController().signal;
    expect(await checkImageFile(new File(["fake"], "image.jpg", { type: "image/jpeg" }), signal)).toBe("imageType");
    expect(await checkImageFile(new File([new Uint8Array(SOURCE_LIMIT + 1)], "large.png"), signal)).toBe("imageSize");
    const bitmap = vi.fn().mockResolvedValue({ width: 319, height: 500, close: vi.fn() });
    vi.stubGlobal("createImageBitmap", bitmap);
    const photo = new File([new Uint8Array([255, 216, 255, 0])], "sample.bin");
    expect(await checkImageFile(photo, signal)).toBe("imageDimensions");
    expect(bitmap).toHaveBeenCalledOnce();
  });
});

describe("same-origin mutation boundary", () => {
  it("checks origin, then ordinary admission and business state", async () => {
    expect((await POST(request(raw, "https://example.test"))).status).toBe(403);
    expect(loadProductAccess).not.toHaveBeenCalled();
    vi.mocked(loadProductAccess).mockResolvedValueOnce({ kind: "redirect", to: "/login" });
    expect((await POST(request(raw))).status).toBe(401);
    vi.mocked(loadProductAccess).mockResolvedValueOnce({ kind: "redirect", to: "/onboarding" });
    expect(await (await POST(request(raw))).json()).toEqual({ error: { code: "ONBOARDING_REQUIRED" } });
    expect(transport).not.toHaveBeenCalled();
  });

  it("rejects owner fields and invalid paths before calling FastAPI", async () => {
    expect((await POST(request({ ...raw, business_id: id }))).status).toBe(422);
    const update = new Request(bff + "/bad", { method: "PUT", headers: { Origin: "http://localhost:3000" } });
    expect((await PUT(update, { params: Promise.resolve({ productId: "bad" }) })).status).toBe(404);
    expect(transport).not.toHaveBeenCalled();
  });

  it("forwards a normalized payload and stable idempotency key and sanitizes uncertain responses", async () => {
    transport.mockRejectedValue(new Error("provider details"));
    const response = await POST(request(raw));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" }, uncertain: true });
    expect(transport).toHaveBeenCalledWith("http://127.0.0.1:8000/me/products", expect.objectContaining({
      method: "POST", cache: "no-store", redirect: "error", body: JSON.stringify(productInputSchema.parse(raw)),
      headers: { Authorization: "Bearer unit-test-bearer", "Content-Type": "application/json", "Idempotency-Key": key },
    }));
  });

  it("preserves known revision conflicts and strips provider details", async () => {
    transport.mockResolvedValue(Response.json({ error: { code: "PRODUCT_VERSION_CONFLICT", message: "private value" } }, { status: 409 }));
    const update = new Request(bff + "/" + id, { method: "PUT", headers: {
      Origin: "http://localhost:3000", "Content-Type": "application/json",
    }, body: JSON.stringify({ product: raw, expected_revision: 1 }) });
    const response = await PUT(update, ctx);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "PRODUCT_VERSION_CONFLICT" } });
  });

  it("enforces actual multipart bytes despite a small declared length", async () => {
    const oversized = new Request(bff + "/" + id + "/images", { method: "POST", headers: {
      Origin: "http://localhost:3000", "Content-Type": "multipart/form-data; boundary=test",
      "Content-Length": "1", "Idempotency-Key": key,
    }, body: new Uint8Array(MULTIPART_LIMIT + 1) });
    expect((await upload(oversized, ctx)).status).toBe(413);
    expect(transport).not.toHaveBeenCalled();
  });

  it("rejects duplicate multipart fields and forwards only approved fields on valid uploads", async () => {
    const body = new FormData();
    body.set("file", new File(["sample"], "private-original.png", { type: "image/png" }));
    body.append("expected_revision", "2");
    body.append("expected_revision", "3");
    const send = () => upload(new Request(bff + "/" + id + "/images", { method: "POST", headers: {
      Origin: "http://localhost:3000", "Idempotency-Key": key,
    }, body }), ctx);
    expect((await send()).status).toBe(422);
    expect(transport).not.toHaveBeenCalled();
    body.set("expected_revision", "2");
    transport.mockRejectedValue(new Error());
    expect((await send()).status).toBe(503);
    const sent: FormData = transport.mock.calls[0][1].body;
    expect(Array.from(sent.keys())).toEqual(["file", "expected_revision"]);
    expect((sent.get("file") as File).name).toBe("product-image");
  });
});
