import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { OnboardingForm } from "@/features/business/onboarding-form";
import { ProductEditor } from "@/features/products/product-editor";
import { productRequest } from "@/features/products/product-change-client";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/products/product-change-client", async importOriginal => ({
  ...await importOriginal<typeof import("@/features/products/product-change-client")>(),
  productRequest: vi.fn(), readLatest: vi.fn(),
}));
function show(children: ReactNode, messages = en, locale = "en") {
  return render(<NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">{children}</NextIntlClientProvider>);
}
beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

it("persists multiple onboarding crafts and Other text through the existing onboarding request", async () => {
  const user = userEvent.setup();
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: "complete" }));
  vi.stubGlobal("fetch", fetcher);
  show(<OnboardingForm />);
  await user.type(screen.getByLabelText(en.Onboarding.fields.name), "Fictional craft studio");
  await user.selectOptions(screen.getByLabelText(en.Onboarding.fields.business_type), "small_business");
  await user.selectOptions(screen.getByLabelText(en.Onboarding.fields.district_code), "galle");
  await user.selectOptions(screen.getByLabelText(en.Onboarding.fields.business_stage), "selling");
  await user.click(screen.getByText(en.Onboarding.chooseCrafts));
  expect(screen.getAllByRole("checkbox")).toHaveLength(14);
  for (const craft of ["batik", "wood_carving", "other_craft"] as const) {
    await user.click(screen.getByRole("checkbox", { name: en.Onboarding.options[craft] }));
  }
  await user.type(screen.getByLabelText(en.Onboarding.otherCraftDetail), "Handmade paper");
  await user.click(screen.getByRole("button", { name: en.Onboarding.continue }));
  await user.click(screen.getByRole("button", { name: en.Onboarding.submit }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/dashboard"));
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    primary_craft: "batik", primary_crafts: ["batik", "other_craft", "wood_carving"],
    other_craft_detail: "Handmade paper",
  });
});

it.each([["en", en], ["si", si], ["ta", ta]] as const)("automatically applies one craft without category or craft type controls in %s", async (locale, messages) => {
  show(<ProductEditor primaryCrafts={["wood_carving"]} />, messages, locale);
  expect(screen.getByText(messages.ProductEditor.essentialsHelpSingle)).toBeVisible();
  expect(document.querySelector('select[name="category"]')).toBeNull();
  expect(document.querySelector('select[name="craft_type"]')).toBeNull();
  expect(document.querySelector('input[name="category"]')).toHaveValue("woodcraft");
  expect(document.querySelector('input[name="craft_type"]')).toHaveValue("wood_carving");
  expect(screen.getByRole("checkbox", { name: messages.Products.materials.wood })).toBeVisible();
  expect(screen.queryByRole("checkbox", { name: messages.Products.materials.cotton })).toBeNull();
  fireEvent.change(screen.getByLabelText(messages.ProductEditor.name, { exact: false }), { target: { value: "Fictional carving" } });
  vi.mocked(productRequest).mockResolvedValueOnce({ ok: false, code: "SERVICE_UNAVAILABLE", uncertain: false });
  fireEvent.click(screen.getByRole("button", { name: messages.ProductEditor.saveDraft }));
  await waitFor(() => expect(productRequest).toHaveBeenCalledOnce());
  expect(vi.mocked(productRequest).mock.calls[0][0]).toMatchObject({ body: {
    category: "woodcraft", craft_type: "wood_carving", selling_unit: "piece",
  } });
});

it("limits multiple categories to selected crafts and changes all product sections for tea and herbs", async () => {
  show(<ProductEditor primaryCrafts={["wood_carving", "tea", "herbal_ayurvedic"]} />);
  const category = screen.getByRole("combobox", { name: new RegExp(en.ProductEditor.category) });
  expect(Array.from((category as HTMLSelectElement).options).map(option => option.value)).toEqual(["", "woodcraft", "tea", "herbal_ayurvedic"]);
  fireEvent.change(category, { target: { value: "tea" } });
  await waitFor(() => expect(document.querySelector('input[name="craft_type"]')).toHaveValue("tea_processing"));
  expect(screen.getByRole("checkbox", { name: en.Products.materials.tea_leaf })).toBeVisible();
  expect(document.querySelector('input[name="height"]')).toBeNull();
  expect(document.querySelector('input[name="length"]')).toBeNull();
  expect(document.querySelector('input[name="volume"]')).toBeNull();
  expect(screen.getByLabelText(new RegExp(en.ProductEditor.netWeight))).toBeVisible();
  expect(screen.getByLabelText(label => label.startsWith(en.ProductEditor.preparationDays))).toBeVisible();
  expect(document.querySelector('select[name="selling_unit"]')).toHaveValue("pack");
  fireEvent.change(screen.getByLabelText(new RegExp(en.ProductEditor.netWeight)), { target: { value: "500" } });
  fireEvent.change(category, { target: { value: "herbal_ayurvedic" } });
  await waitFor(() => expect(document.querySelector('input[name="weight"]')).toHaveValue(""));
  expect(screen.getByLabelText(new RegExp(en.ProductEditor.volume), { selector: "input" })).toBeVisible();
  expect(document.querySelector('select[name="selling_unit"]')).toHaveValue("bottle");
  expect(screen.getByRole("checkbox", { name: en.Products.materials.herb })).toBeVisible();
});
