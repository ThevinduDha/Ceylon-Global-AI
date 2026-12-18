import { expect, it } from "vitest";
import { galleryParams, galleryQuery } from "@/features/dashboard/buyer-gallery";
import { money, quantityTotal } from "@/features/marketplace/contract";

it("requires a currency before constructing price filters or price ordering", () => {
  const without = galleryParams(galleryQuery({ minimum: "10", maximum: "100", sort: "price_desc" }));
  expect(without.has("minimum")).toBe(false);
  expect(without.has("maximum")).toBe(false);
  expect(without.has("sort")).toBe(false);

  const withCurrency = galleryParams(galleryQuery({
    q: "batik", category: "accessory", craft: "batik", availability: "in_stock",
    currency: "LKR", minimum: "10", maximum: "100", sort: "price_desc",
  }));
  expect(Object.fromEntries(withCurrency)).toMatchObject({
    q: "batik", category: "accessory", craft: "batik", availability: "in_stock",
    currency: "LKR", minimum: "10", maximum: "100", sort: "price_desc",
  });
});

it("omits product filters when switching to artisans", () => {
  const params = galleryParams(galleryQuery({ kind: "artisan", currency: "USD", craft: "handloom", sort: "price_asc" }));
  expect(params.get("kind")).toBe("artisan");
  expect(params.has("craft")).toBe(false);
  expect(params.has("currency")).toBe(false);
  expect(params.has("sort")).toBe(false);
});

it("calculates checkout review totals exactly in minor units", () => {
  expect(quantityTotal("999999999.99", 99999)).toBe("99998999999000.01");
  expect(quantityTotal("0.09", 3)).toBe("0.27");
  expect(money("1.2", "LKR")).toBe("LKR 1.20");
});
