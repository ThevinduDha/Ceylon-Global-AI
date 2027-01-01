import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { OnboardingForm } from "@/features/business/onboarding-form";
import en from "@/i18n/messages/en.json";
import ta from "@/i18n/messages/ta.json";
import { render } from "../render-with-intl";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
const t = en.Onboarding;
afterEach(() => { vi.unstubAllGlobals(); replace.mockClear(); });

async function enterEssentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(t.fields.name), "  Studio  ");
  await user.selectOptions(screen.getByLabelText(t.fields.business_type), "small_business");
  await user.selectOptions(screen.getByLabelText(t.fields.district_code), "galle");
  await user.selectOptions(screen.getByLabelText(t.fields.business_stage), "selling");
  await user.click(screen.getByText(t.chooseCrafts));
  await user.click(screen.getByRole("checkbox", { name: t.options.batik }));
  await user.click(screen.getByRole("button", { name: t.continue }));
  await expect(screen.findByRole("heading", { name: t.experience })).resolves.toBeVisible();
}

it("localizes required errors and focuses the first invalid field", async () => {
  const user = userEvent.setup();
  render(<OnboardingForm />, "ta");
  await user.click(screen.getByRole("button", { name: ta.Onboarding.continue }));
  expect(await screen.findByText(ta.Onboarding.validation.name)).toBeVisible();
  expect(screen.getByLabelText(ta.Onboarding.fields.name)).toHaveFocus();
});

it("preserves answers on Back, focuses the next heading and limits objectives", async () => {
  const user = userEvent.setup();
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<OnboardingForm />);
  await enterEssentials(user);
  expect(screen.getByRole("heading", { name: t.experience })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: t.back }));
  expect(screen.getByLabelText(t.fields.name)).toHaveValue("  Studio  ");
  expect(screen.getByLabelText(t.fields.district_code)).toHaveValue("galle");
  await user.click(screen.getByRole("button", { name: t.continue }));
  for (const label of [t.options.build_portfolio, t.options.grow_local_sales, t.options.find_export_markets]) {
    await user.click(screen.getByRole("checkbox", { name: label }));
  }
  expect(screen.getByText("3 of 3 selected")).toBeVisible();
  expect(screen.getByRole("checkbox", { name: t.options.improve_pricing })).toBeDisabled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("serializes required-only data, prevents double submission and navigates after confirmation", async () => {
  const user = userEvent.setup();
  let complete!: (response: Response) => void;
  const fetcher = vi.fn(() => new Promise<Response>((resolve) => { complete = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  render(<OnboardingForm />);
  await enterEssentials(user);
  await user.dblClick(screen.getByRole("button", { name: t.submit }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(fetcher).toHaveBeenCalledWith("/onboarding/complete", expect.objectContaining({
    method: "POST", body: JSON.stringify({
      name: "Studio", business_type: "small_business", district_code: "galle", business_stage: "selling",
      primary_craft: "batik", primary_crafts: ["batik"], other_craft_detail: null, sales_channels: [], market_experience: null, objectives: [],
    }),
  }));
  expect(screen.getByRole("button", { name: t.back })).toBeDisabled();
  expect(replace).not.toHaveBeenCalled();
  complete(Response.json({ status: "complete" }, { status: 201 }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
});

it("keeps an ambiguous submission intact until equivalent replay succeeds", async () => {
  const user = userEvent.setup();
  const fetcher = vi.fn()
    .mockRejectedValueOnce(new TypeError("transport"))
    .mockResolvedValueOnce(Response.json({ status: "complete" }));
  vi.stubGlobal("fetch", fetcher);
  render(<OnboardingForm />);
  await enterEssentials(user);
  await user.click(screen.getByRole("checkbox", { name: t.options.find_export_markets }));
  await user.click(screen.getByRole("button", { name: t.submit }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.retryHint);
  expect(screen.getByRole("checkbox", { name: t.options.find_export_markets })).toBeChecked();
  await user.click(screen.getByRole("button", { name: t.retry }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
});

it("offers the guarded dashboard on a saved-business conflict", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
    { status: "error", code: "ONBOARDING_ALREADY_COMPLETE" }, { status: 409 },
  )));
  render(<OnboardingForm />);
  await enterEssentials(user);
  await user.click(screen.getByRole("button", { name: t.submit }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.ONBOARDING_ALREADY_COMPLETE);
  expect(screen.getByRole("link", { name: t.dashboardLink })).toHaveAttribute("href", "/dashboard");
  expect(replace).not.toHaveBeenCalled();
});
