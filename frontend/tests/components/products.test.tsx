import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { formatProductDecimal, ProductDetails } from "@/features/products/product-detail";
import {
  normalizeProductQuery, productDetailSchema, productImageHref, productListHref, productPageSchema,
  type ProductDetail,
} from "@/features/products/product-contract";
import { ProductFilters, ProductResults } from "@/features/products/product-list";
import { ProductPhoto } from "@/features/products/product-media";
import { ProductIssue } from "@/features/products/product-workspace";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

vi.mock("@/features/workspace/workspace-shell", () => ({
  WorkspacePageHeading: ({ title }: { title: string }) => <h1>{title}</h1>,
  WorkspaceShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

const productId = "d700f0c5-13bb-456c-8b75-3827e802e389";
const date = "2026-12-08T12:26:10.367163Z";
const images = ["849b1fbb-be69-4616-872c-f0ef9f4eb710", "1b6f002d-bcc3-4bfd-872c-dfafc094d320"]
  .map((id, position) => ({ id, position, width: 480, height: 320, byte_size: 2048, content_type: "image/webp" as const, alt_text: "Sample " + (position + 1), created_at: date }));
const summary = { id: productId, name: "Écharpe බතික් கைத்தறி", category: "apparel" as const,
  craft_type: "batik" as const, status: "draft" as const, revision: 2, created_at: date, updated_at: date, primary_image: images[0] };
const detail: ProductDetail = {
  ...summary, description: "Hand dyed", materials: ["cotton"], colours: ["blue"], production_technique: null,
  length: "120.50", width: null, height: null, dimension_unit: "cm", weight: null, weight_unit: null,
  selling_price: "0.00", production_cost: null, currency: "LKR", minimum_order_quantity: null,
  availability: null, lead_time_days: 0, images,
};
function show(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en" timeZone="Asia/Colombo" messages={{ Products: en.Products, ProductEditor: en.ProductEditor, Common: en.Common }}>{node}</NextIntlClientProvider>);
}

describe("catalogue contracts", () => {
  it("accepts the approved read models and rejects foreign keys and inexact money", () => {
    expect(productPageSchema.safeParse({ items: [summary], next_cursor: "eyJ9" }).success).toBe(true);
    expect(productDetailSchema.safeParse(detail).success).toBe(true);
    expect(productDetailSchema.safeParse({ ...detail, selling_price: 0 }).success).toBe(false);
    expect(productDetailSchema.safeParse({ ...detail, images: [...images].reverse() }).success).toBe(false);
    expect(productPageSchema.safeParse({ items: [{ ...summary, business_id: productId }], next_cursor: null }).success).toBe(false);
    expect(productPageSchema.safeParse({ items: [{ ...summary, primary_image: { ...images[0], object_key: "unapproved" } }], next_cursor: null }).success).toBe(false);
  });

  it("normalizes query parameters and safely round trips combinations", () => {
    expect(normalizeProductQuery({ q: ["one", "two"], category: "unknown", status: "removed", cursor: "../", sort: "wrong" }))
      .toEqual({ q: "", category: undefined, craft_type: undefined, status: "current", sort: "recently_updated", cursor: undefined });
    const query = normalizeProductQuery({ q: "  E\u0301  බතික් ", status: "archived", category: "apparel", craft_type: "batik", sort: "oldest", cursor: "abc_90" });
    expect(query.q).toBe("É  බතික්");
    const params = new URL(productListHref(query), "http://localhost").searchParams;
    expect(Object.fromEntries(params)).toEqual(query);
    expect(Array.from(normalizeProductQuery({ q: "😀".repeat(150) }).q)).toHaveLength(100);
    expect(normalizeProductQuery({ q: "word\nword" }).q).toBe("");
  });

  it("keeps message keys and ICU variables in sync", () => {
    const flatten = (value: object, prefix = ""): [string, string[]][] => Object.entries(value).flatMap(
      ([key, entry]) => typeof entry === "string"
        ? [[prefix + key, [...entry.matchAll(/{([a-zA-Z][a-zA-Z0-9]*)(?:[,}])/g)].map((match) => match[1]).sort()]]
        : flatten(entry, prefix + key + "."));
    expect(flatten(si.Products)).toEqual(flatten(en.Products));
    expect(flatten(ta.Products)).toEqual(flatten(en.Products));
    expect(flatten(si.ProductEditor)).toEqual(flatten(en.ProductEditor));
    expect(flatten(ta.ProductEditor)).toEqual(flatten(en.ProductEditor));
  });
});

it("renders only real summary information, preserves filters and exposes cursor navigation", () => {
  const query = normalizeProductQuery({ q: "Écharpe", status: "draft", cursor: "older" });
  show(<ProductResults data={{ items: [summary], next_cursor: "newer" }} query={query} />);
  expect(screen.getByRole("link", { name: summary.name })).toHaveAttribute("href", "/products/" + productId + "?q=%C3%89charpe&status=draft&cursor=older");
  expect(screen.getByText("1 product on this page")).toBeVisible();
  expect(screen.getByText("Draft")).toBeVisible();
  expect(screen.queryByText("Selling price")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Next page" }).getAttribute("href")).toContain("cursor=newer");
  expect(screen.getByRole("link", { name: "First page" }).getAttribute("href")).not.toContain("cursor");
});

it("distinguishes loading from a failed photo and loads a replacement independently", async () => {
  const props = { alt: "Woven swatch", unavailable: "Photograph unavailable", sizes: "320px" };
  const { rerender } = render(<ProductPhoto {...props} src="/first.webp" />);
  const loading = screen.getByRole("img", { name: props.alt });
  expect(loading.parentElement).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText(props.unavailable)).not.toBeInTheDocument();
  fireEvent.error(loading);
  expect(screen.getByText(props.unavailable)).toBeVisible();
  rerender(<ProductPhoto {...props} src="/second.webp" />);
  const replacement = screen.getByRole<HTMLImageElement>("img", { name: props.alt });
  replacement.parentElement!.style.position = "relative";
  replacement.width = 320;
  replacement.height = 200;
  expect(replacement.parentElement).toHaveAttribute("aria-busy", "true");
  fireEvent.load(replacement);
  await waitFor(() => expect(replacement.parentElement).not.toHaveAttribute("aria-busy"));
  expect(screen.queryByText(props.unavailable)).not.toBeInTheDocument();
});

it("submits filters explicitly without a cursor and shows a clear action", () => {
  show(<ProductFilters query={normalizeProductQuery({ q: "handloom", category: "apparel", cursor: "older" })} />);
  const form = screen.getByRole("form", { name: "Product filters" }) as HTMLFormElement;
  expect(new FormData(form).get("category")).toBe("apparel");
  expect(new FormData(form).get("cursor")).toBeNull();
  expect(screen.getByRole("searchbox")).toHaveValue("handloom");
  expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/products");
});

it("distinguishes empty, filtered and unavailable catalogues", () => {
  const results = { items: [], next_cursor: null };
  const { unmount } = show(<ProductResults data={results} query={normalizeProductQuery({})} />);
  expect(screen.getByText("Your catalogue is empty")).toBeVisible();
  unmount();
  const filtered = show(<ProductResults data={results} query={normalizeProductQuery({ q: "absent" })} />);
  expect(screen.getByText("No matching products")).toBeVisible();
  filtered.unmount();
  show(<ProductIssue kind="unavailable" href="/products?q=absent" />);
  expect(screen.getByRole("alert")).toHaveTextContent("Products are temporarily unavailable");
  expect(screen.getByRole("link", { name: "Retry" })).toHaveAttribute("href", "/products?q=absent");
});

it("renders exact zero and unknown values without revealing internal metadata", () => {
  show(<ProductDetails product={detail} backHref="/products?status=draft" />);
  expect(screen.getByRole("heading", { name: summary.name })).toBeVisible();
  const commercial = screen.getByRole("heading", { name: "Commercial details" }).closest("section")!;
  expect(within(commercial).getByText(/LKR\s*0\.00/)).toBeVisible();
  expect(within(commercial).getAllByText("Not recorded")).toHaveLength(2);
  expect(screen.getByText(/120\.50\s*cm/)).toBeVisible();
  expect(screen.getByText("0 days")).toBeVisible();
  expect(screen.queryByText(productId)).not.toBeInTheDocument();
  expect(formatProductDecimal("999999999.99", "en", { style: "currency", currency: "USD" })).toBe("$999,999,999.99");
});

it("selects thumbnails with keyboard and shows a fallback for a failed photo", () => {
  show(<ProductDetails product={detail} backHref="/products" />);
  const gallery = screen.getByRole("region", { name: "Product image gallery" });
  const first = within(gallery).getByRole("button", { name: "Show photo 1" });
  const second = within(gallery).getByRole("button", { name: "Show photo 2" });
  expect(first).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(second).toHaveFocus();
  expect(second).toHaveAttribute("aria-pressed", "true");
  const photo = within(gallery).getByRole("img", { name: "Sample 2" });
  expect(new URL(photo.getAttribute("src")!, window.location.href).pathname).toBe(productImageHref(productId, images[1].id));
  fireEvent.error(photo);
  expect(within(gallery).getByText("Image unavailable")).toBeVisible();
});

it("shows a product card placeholder with no image request", () => {
  show(<ProductResults data={{ items: [{ ...summary, primary_image: null }], next_cursor: null }}
    query={normalizeProductQuery({})} />);
  expect(screen.getByText("Image unavailable")).toBeVisible();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
