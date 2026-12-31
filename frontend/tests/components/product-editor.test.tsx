import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ProductEditor } from "@/features/products/product-editor";
import { productRequest, readLatest } from "@/features/products/product-change-client";
import type { ProductDetail } from "@/features/products/product-contract";
import { productInputSchema } from "@/features/products/product-edit-contract";
import { ProductImageEditor } from "@/features/products/product-image-editor";
import { checkImageFile } from "@/features/products/product-image-file";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/products/product-change-client", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/products/product-change-client")>(), productRequest: vi.fn(), readLatest: vi.fn(),
}));
vi.mock("@/features/products/product-image-file", () => ({ checkImageFile: vi.fn(), imageAccept: "image/png" }));
const write = vi.mocked(productRequest);
const read = vi.mocked(readLatest);
const date = "2026-12-08T12:26:10.367163Z";
const detail = {
  ...productInputSchema.parse({ name: "Textile sample", category: "accessory", craft_type: "batik" }),
  id: "d700f0c5-13bb-456c-8b75-3827e802e389", revision: 2, status: "draft",
  created_at: date, updated_at: date, primary_image: null, images: [],
} satisfies ProductDetail;
const messages = { ProductEditor: en.ProductEditor, Products: en.Products, Common: en.Common, Accessibility: en.Accessibility };
function show(children: ReactNode) {
  return render(<NextIntlClientProvider locale="en" timeZone="Asia/Colombo" messages={messages}>{children}</NextIntlClientProvider>);
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

it.each([ ["en", en], ["si", si], ["ta", ta] ] as const)("saves a woodcraft selection with translated labels in %s", async (locale, catalogue) => {
  const translated = { ProductEditor: catalogue.ProductEditor, Products: catalogue.Products, Common: catalogue.Common, Accessibility: catalogue.Accessibility };
  render(<NextIntlClientProvider locale={locale} timeZone="Asia/Colombo" messages={translated}><ProductEditor /></NextIntlClientProvider>);
  expect(screen.getByRole("option", { name: catalogue.Products.categories.woodcraft })).toHaveValue("woodcraft");
  expect(screen.getByRole("option", { name: catalogue.Products.crafts.wood_carving })).toHaveValue("wood_carving");
  fireEvent.change(screen.getByLabelText(catalogue.ProductEditor.name, { exact: false }), { target: { value: "Fictional carved peacock" } });
  fireEvent.change(screen.getByLabelText(catalogue.ProductEditor.category, { exact: false, selector: 'select[name="category"]' }), { target: { value: "woodcraft" } });
  fireEvent.change(screen.getByLabelText(catalogue.Products.craftType, { exact: false, selector: 'select[name="craft_type"]' }), { target: { value: "wood_carving" } });
  write.mockResolvedValueOnce({ ok: true, product: { ...detail, name: "Fictional carved peacock", category: "woodcraft", craft_type: "wood_carving" } });
  fireEvent.click(screen.getByRole("button", { name: catalogue.ProductEditor.saveDraft }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/products/" + detail.id + "/edit#product-images"));
  expect(write).toHaveBeenCalledOnce();
  expect(write.mock.calls[0][0]).toMatchObject({ method: "POST", body: { name: "Fictional carved peacock", category: "woodcraft", craft_type: "wood_carving" } });
});

it("focuses required fields, submits once and retries uncertain creation with the original key and payload", async () => {
  show(<ProductEditor />);
  const save = screen.getByRole("button", { name: en.ProductEditor.saveDraft });
  fireEvent.click(save);
  expect(await screen.findAllByText(en.ProductEditor.validation.required)).toHaveLength(3);
  const name = screen.getByLabelText(en.ProductEditor.name, { exact: false });
  expect(name).toHaveFocus();
  fireEvent.change(name, { target: { value: "துணி · බතික්" } });
  fireEvent.change(screen.getByLabelText(en.ProductEditor.category, { exact: false }), { target: { value: "accessory" } });
  fireEvent.change(screen.getByLabelText(en.Products.craftType, { exact: false }), { target: { value: "batik" } });

  write.mockResolvedValueOnce({ ok: false, code: "SERVICE_UNAVAILABLE", uncertain: true });
  fireEvent.click(save);
  fireEvent.click(save);
  const retry = await screen.findByRole("button", { name: en.ProductEditor.retrySame });
  expect(write).toHaveBeenCalledOnce();
  expect(name).toBeDisabled();
  expect(name).toHaveValue("துணி · බතික්");
  const request = write.mock.calls[0][0];
  write.mockResolvedValueOnce({ ok: true, product: detail });
  fireEvent.click(retry);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/products/" + detail.id + "/edit#product-images"));
  expect(write.mock.calls[1][0]).toEqual(request);
});

it("keeps an edit draft, reviews a newer saved value and uses its revision only after explicit confirmation and save", async () => {
  show(<ProductEditor product={detail} />);
  const name = screen.getByLabelText(en.ProductEditor.name, { exact: false });
  fireEvent.change(name, { target: { value: "Keep my edit" } });
  write.mockResolvedValueOnce({ ok: false, code: "PRODUCT_VERSION_CONFLICT", uncertain: false });
  read.mockResolvedValueOnce({ ok: true, product: { ...detail, name: "New saved name", revision: 3 } });
  const save = screen.getByRole("button", { name: en.ProductEditor.save });
  fireEvent.click(save);
  expect(await screen.findByText("New saved name")).toBeVisible();
  expect(name).toHaveValue("Keep my edit");
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: en.ProductEditor.keepDraft }));
  expect(write).toHaveBeenCalledOnce();
  write.mockResolvedValueOnce({ ok: true, product: { ...detail, name: "Keep my edit", revision: 4 } });
  fireEvent.click(save);
  expect(await screen.findByText(en.ProductEditor.saved)).toBeVisible();
  expect(write.mock.calls[1][0]).toMatchObject({ body: { expected_revision: 3, product: { name: "Keep my edit" } } });
});

it("makes the selected photo primary by submitting a complete order and preserves alternative text", async () => {
  const image = { id: "849b1fbb-be69-4616-872c-f0ef9f4eb710", position: 0, width: 480, height: 320,
    byte_size: 2048, content_type: "image/webp" as const, alt_text: "First", created_at: date };
  const second = { ...image, id: "1b6f002d-bcc3-4bfd-872c-dfafc094d320", position: 1, alt_text: "Second" };
  const update = vi.fn();
  const next = { ...detail, revision: 3, primary_image: second, images: [second, image] };
  show(<ProductImageEditor product={{ ...detail, images: [image, second], primary_image: image }}
    blocked={false} update={update} onBusyChange={vi.fn()} onPendingChange={vi.fn()} />);
  write.mockResolvedValueOnce({ ok: true, product: next });
  fireEvent.click(screen.getByRole("button", { name: "Make photo 2 primary" }));
  await waitFor(() => expect(update).toHaveBeenCalledWith(next));
  expect(write.mock.calls[0][0]).toMatchObject({ body: { expected_revision: 2, images: [
    { image_id: second.id, alt_text: "Second" }, { image_id: image.id, alt_text: "First" },
  ] } });
});

it("revokes local preview URLs when the picker is cleared", async () => {
  vi.mocked(checkImageFile).mockResolvedValue(undefined);
  const revoke = vi.fn();
  const originalUrl = URL;
  vi.stubGlobal("URL", Object.assign(class extends originalUrl {}, { createObjectURL: () => "blob:synthetic", revokeObjectURL: revoke }));
  show(<ProductImageEditor product={detail} blocked={false} update={vi.fn()} onBusyChange={vi.fn()} onPendingChange={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(en.ProductEditor.choosePhoto), { target: { files: [new File(["synthetic"], "photo.png")] } });
  expect(await screen.findByRole("img", { name: en.ProductEditor.preview })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: en.ProductEditor.cancelSelection }));
  expect(revoke).toHaveBeenCalledWith("blob:synthetic");
});

it("allows replacement at the photo limit and focuses the authorized replacement picker", () => {
  const images = Array.from({ length: 6 }, (_, position) => ({
    id: "849b1fbb-be69-4616-872c-f0ef9f4eb71" + position,
    position, width: 480, height: 320, byte_size: 2048, content_type: "image/webp" as const,
    alt_text: "Synthetic photo " + position, created_at: date,
  }));
  show(<ProductImageEditor product={{ ...detail, images, primary_image: images[0] }}
    blocked={false} update={vi.fn()} onBusyChange={vi.fn()} onPendingChange={vi.fn()} />);
  expect(screen.queryByLabelText(en.ProductEditor.choosePhoto)).toBeNull();
  expect(screen.getByText(en.ProductEditor.atLimit)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Replace photo 1" }));
  expect(screen.getByLabelText("Choose a replacement for photo 1")).toHaveFocus();
});
