import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { Checkout } from "@/features/marketplace/actions";
import { SimulationPayment } from "@/features/marketplace/simulation-payment";
import { offerSchema, orderSchema } from "@/features/marketplace/contract";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const request = vi.fn<typeof fetch>();
const reference = "98000000-0000-4000-8000-000000000001";
const pending = orderSchema.parse({ reference, snapshot: { name: "Fictional batik", business_name: "Fictional workshop",
  slug: "artisan-0000000000000001", description: null, image: { asset_id: reference, width: 480, height: 320, alt_text: null } },
  unit_price: "1250.00", total: "2500.00", quantity: 2, currency: "LKR", payment_status: "pending", order_status: "placed",
  payment_mode: "simulation", sandbox: true, provider_reference: null, created_at: "2026-12-31T01:00:00Z", updated_at: "2026-12-31T01:00:00Z" });
const offer = offerSchema.parse({ gallery_id: reference, asset_id: reference, slug: pending.snapshot.slug, revision: 1,
  price: "1250.00", currency: "LKR", availability: "in_stock", minimum_quantity: 2, lead_time_days: 3, materials: ["cotton"],
  length: null, width: null, height: null, dimension_unit: null, weight: null, weight_unit: null, craft_type: "batik" });

afterEach(() => { vi.unstubAllGlobals(); request.mockReset(); router.refresh.mockReset(); sessionStorage.clear(); });

for (const [locale, messages] of [["en", en], ["si", si], ["ta", ta]] as const) {
  it.each(["success", "failed", "cancelled"] as const)(`completes checkout and displays an explicit %s simulation in ${locale}`, async outcome => {
    vi.stubGlobal("fetch", request);
    request.mockResolvedValueOnce(Response.json({ order: pending, checkout: null }));
    request.mockResolvedValueOnce(Response.json({ ...pending, payment_status: outcome === "success" ? "verified" : outcome,
      order_status: outcome === "success" ? "placed" : "cancelled" }));
    render(<NextIntlClientProvider locale={locale} timeZone="Asia/Colombo" messages={messages}><Checkout offer={offer} /></NextIntlClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: messages.Marketplace.confirm }));
    const choice = await screen.findByRole("button", { name: messages.Marketplace[`simulate_${outcome}`] });
    expect(screen.getByText(messages.Marketplace.simulationNotice)).toBeVisible();
    fireEvent.click(choice);
    const confirmation = outcome === "success" ? messages.Marketplace.simulation_verified : outcome === "failed" ? messages.Marketplace.simulation_failed : messages.Marketplace.simulation_cancelled;
    expect(await screen.findByText(confirmation)).toBeVisible();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe("/api/marketplace?action=simulate&id=" + reference);
    expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ outcome });
    expect(screen.getByRole("link", { name: messages.Marketplace.myOrders })).toHaveAttribute("href", "/buyer/dashboard?view=orders");
    expect(router.refresh).toHaveBeenCalledOnce();
  });
}

it("keeps an uncertain choice stable and retries without creating another order", async () => {
  vi.stubGlobal("fetch", request);
  request.mockRejectedValueOnce(new Error("lost response"));
  render(<NextIntlClientProvider locale="en" messages={en}><SimulationPayment order={pending} /></NextIntlClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: en.Marketplace.simulate_failed }));
  expect(await screen.findByRole("alert")).toHaveTextContent(en.Marketplace.simulationRetry);
  expect(screen.getByRole("button", { name: en.Marketplace.simulate_success })).toBeDisabled();
  expect(screen.getByRole("button", { name: en.Marketplace.simulate_cancelled })).toBeDisabled();
  request.mockResolvedValueOnce(Response.json({ ...pending, payment_status: "failed", order_status: "cancelled" }));
  fireEvent.click(screen.getByRole("button", { name: en.Marketplace.simulate_failed }));
  expect(await screen.findByText(en.Marketplace.simulation_failed)).toBeVisible();
  expect(request.mock.calls[0]).toEqual(request.mock.calls[1]);
});

it("dispatches only one mutation while a choice is pending", async () => {
  vi.stubGlobal("fetch", request);
  let finish: (response: Response) => void = () => {};
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
  render(<NextIntlClientProvider locale="en" messages={en}><SimulationPayment order={pending} /></NextIntlClientProvider>);
  const success = screen.getByRole("button", { name: en.Marketplace.simulate_success });
  fireEvent.click(success); fireEvent.click(success);
  expect(request).toHaveBeenCalledOnce();
  finish(Response.json({ ...pending, payment_status: "verified" }));
  await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
});

it("offers no simulation mutation for provider orders", () => {
  render(<NextIntlClientProvider locale="en" messages={en}><SimulationPayment order={{ ...pending, payment_mode: "provider" }} /></NextIntlClientProvider>);
  expect(screen.queryByRole("button")).toBeNull();
});

it("explains a disabled simulation without offering payment controls", () => {
  render(<NextIntlClientProvider locale="en" messages={en}><SimulationPayment order={pending} enabled={false} /></NextIntlClientProvider>);
  expect(screen.getByText(en.Marketplace.simulationUnavailable)).toBeVisible();
  expect(screen.queryByRole("button")).toBeNull();
});

it("does not confirm a mismatched server result", async () => {
  vi.stubGlobal("fetch", request);
  request.mockResolvedValueOnce(Response.json({ ...pending, payment_status: "cancelled" }));
  render(<NextIntlClientProvider locale="en" messages={en}><SimulationPayment order={pending} /></NextIntlClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: en.Marketplace.simulate_success }));
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(router.refresh).not.toHaveBeenCalled();
});
