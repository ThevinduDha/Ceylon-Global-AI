import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { BusinessEditor } from "@/features/business/business-editor";
import type { BusinessSettings } from "@/features/business/business-settings-contract";
import en from "@/i18n/messages/en.json";
import { render } from "../render-with-intl";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const t = en.Settings;
const fields = en.Onboarding.fields;
const options = en.Onboarding.options;
const initial: BusinessSettings = {
  revision: 2,
  business: {
    name: "කපුதமிழ்".repeat(10) + " Studio", business_type: "small_business", district_code: "galle", business_stage: "selling",
    primary_craft: "batik", sales_channels: ["direct_in_person"], market_experience: "both", objectives: ["build_portfolio"],
  },
};

beforeEach(() => vi.resetAllMocks());

it("prefills authoritative values, shows the derived province and limits objectives to three", async () => {
  const user = userEvent.setup();
  render(<BusinessEditor initial={initial} />);
  expect(screen.getByLabelText(fields.name)).toHaveValue(initial.business.name);
  expect(screen.getByRole("checkbox", { name: options.direct_in_person })).toBeChecked();
  expect(screen.getByLabelText(fields.market_experience)).toHaveValue("both");
  expect(screen.getByText(t.noChanges)).toBeVisible();
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled();
  await user.selectOptions(screen.getByLabelText(fields.district_code), "kandy");
  expect(screen.getByText(en.Onboarding.province.replace("{province}", en.Onboarding.provinces.central))).toBeVisible();
  await user.click(screen.getByRole("checkbox", { name: options.improve_pricing }));
  await user.click(screen.getByRole("checkbox", { name: options.grow_local_sales }));
  expect(screen.getByRole("checkbox", { name: options.find_export_markets })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: options.build_portfolio }));
  expect(screen.getByRole("checkbox", { name: options.find_export_markets })).toBeEnabled();
});

it("clears optional fields, prevents duplicate writes and adopts the confirmed save", async () => {
  const user = userEvent.setup();
  let finish: (response: Response) => void = () => {};
  const fetcher = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  render(<BusinessEditor initial={initial} />);
  await user.click(screen.getByRole("checkbox", { name: options.direct_in_person }));
  await user.click(screen.getByRole("checkbox", { name: options.build_portfolio }));
  await user.selectOptions(screen.getByLabelText(fields.market_experience), "");
  const form = screen.getByRole("button", { name: t.save }).closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  const expected = { ...initial.business, sales_channels: [], objectives: [], market_experience: null };
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ business: expected, expected_revision: 2 });
  finish(Response.json({ status: "saved", current: { business: expected, revision: 3 } }));
  expect(await screen.findByText(t.saved)).toBeVisible();
  expect(router.refresh).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled();
});

it("keeps the draft after conflict until the user explicitly replaces it", async () => {
  const user = userEvent.setup();
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ status: "error", code: "BUSINESS_VERSION_CONFLICT" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ status: "saved", current: { business: { ...initial.business, name: "Latest" }, revision: 3 } }));
  vi.stubGlobal("fetch", fetcher);
  render(<BusinessEditor initial={initial} />);
  const name = screen.getByLabelText(fields.name);
  await user.clear(name);
  await user.type(name, "My draft");
  await user.click(screen.getByRole("button", { name: t.save }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.BUSINESS_VERSION_CONFLICT);
  expect(name).toHaveValue("My draft");
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: t.loadLatest }));
  expect(name).toHaveValue("My draft");
  expect(fetcher).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: t.replaceDraft }));
  await waitFor(() => expect(name).toHaveValue("Latest"));
});

it("confirms cancellation only when there are unsaved changes", async () => {
  const user = userEvent.setup();
  render(<BusinessEditor initial={initial} />);
  await user.type(screen.getByLabelText(fields.name), " Edit");
  await user.click(screen.getByRole("button", { name: t.cancel }));
  expect(screen.getByText(t.confirmCancel)).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: t.discard }));
  expect(router.push).toHaveBeenCalledExactlyOnceWith("/settings");
});
