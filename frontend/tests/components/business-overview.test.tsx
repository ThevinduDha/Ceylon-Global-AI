import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";

import { businessSchema, objectiveCodes, type Business } from "@/features/business/onboarding-contract";
import { BusinessOverview } from "@/features/dashboard/business-overview";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const timestamp = "2026-12-07T08:00:00Z";
const baseline = businessSchema.parse({
  id: "b3e8c347-63c8-4b39-bdc2-f3fe70bd639c",
  name: "Loom Studio",
  business_type: "small_business",
  district_code: "galle",
  province_code: "southern",
  business_stage: "selling",
  primary_craft: "batik",
  sales_channels: [],
  market_experience: null,
  objectives: [],
  onboarding_completed_at: timestamp,
  created_at: timestamp,
  updated_at: timestamp,
  revision: 1,
});
const name = "தமிழ்සිංහල".repeat(10);

function show(locale: string, messages: typeof en, changes: Partial<Business> = {}) {
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <BusinessOverview displayName={name} business={{ ...baseline, ...changes }} />
    </NextIntlClientProvider>,
  );
}

it.each([["en", en], ["si", si], ["ta", ta]] as const)("renders saved localized details and long Unicode names in %s", (locale, messages) => {
  show(locale, messages, { sales_channels: ["direct_in_person"], market_experience: "both" });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(messages.Dashboard.welcome.replace("{name}", name));
  const overview = within(screen.getByRole("region", { name: messages.Dashboard.business }));
  for (const value of [
    baseline.name, messages.Onboarding.districts.galle, messages.Onboarding.provinces.southern,
    ...(["small_business", "selling", "batik", "direct_in_person", "both"] as const).map((key) => messages.Onboarding.options[key]),
  ]) expect(overview.getByText(value, { exact: true })).toBeVisible();
  expect(overview.queryByText(baseline.id)).not.toBeInTheDocument();
  expect(screen.getByText(messages.Onboarding.completeTitle)).toBeVisible();
});

it.each([0, 1, 2, 3])("renders exactly %i saved objectives and omits absent sales details", (count) => {
  show("en", en, { objectives: objectiveCodes.slice(0, count) });
  const objectives = within(screen.getByRole("region", { name: en.Onboarding.fields.objectives }));
  expect(objectives.queryAllByRole("listitem")).toHaveLength(count);
  for (const code of objectiveCodes.slice(0, count)) expect(objectives.getByText(en.Onboarding.options[code])).toBeVisible();
  expect(screen.queryByText(en.Onboarding.fields.sales_channels)).not.toBeInTheDocument();
  expect(screen.queryByText(en.Onboarding.fields.market_experience)).not.toBeInTheDocument();
  if (count === 0) expect(objectives.getByText(en.Dashboard.noObjectives)).toBeVisible();
});

it("labels all seven planned capabilities and offers no speculative links or metrics", () => {
  show("en", en);
  const guidance = within(screen.getByRole("region", { name: en.Dashboard.next }));
  expect(guidance.getByText(en.Workspace.upcoming)).toBeVisible();
  expect(guidance.getAllByRole("listitem").map((item) => item.textContent)).toEqual(Object.values(en.Dashboard.capabilities));
  expect(guidance.queryAllByRole("link")).toHaveLength(0);
  expect(screen.queryByText(/revenue|customer count|readiness score|market demand/i)).not.toBeInTheDocument();
});
