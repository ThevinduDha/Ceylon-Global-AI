import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";

import { businessSchema, objectiveCodes, type Business } from "@/features/business/onboarding-contract";
import { BusinessOverview } from "@/features/dashboard/business-overview";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { product } from "../fixtures/product-studio";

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

function show(locale: string, messages: typeof en, changes: Partial<Business> = {}, activity: Partial<React.ComponentProps<typeof BusinessOverview>> = {}) {
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <BusinessOverview displayName={name} business={{ ...baseline, ...changes }} portfolio="uninitialized" {...activity} />
    </NextIntlClientProvider>,
  );
}

it.each([["en", en], ["si", si], ["ta", ta]] as const)("renders saved localized details and long Unicode names in %s", (locale, messages) => {
  show(locale, messages, { sales_channels: ["direct_in_person"], market_experience: "both" });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(messages.Dashboard.welcome.replace("{name}", name));
  expect(screen.getByText(baseline.name, { exact: true })).toBeVisible();
  const overview = within(screen.getByRole("region", { name: messages.Dashboard.business }));
  for (const value of [
    messages.Onboarding.districts.galle, messages.Onboarding.provinces.southern,
    ...(["small_business", "selling", "batik", "direct_in_person", "both"] as const).map((key) => messages.Onboarding.options[key]),
  ]) expect(overview.getByText(value, { exact: true })).toBeVisible();
  expect(overview.queryByText(baseline.id)).not.toBeInTheDocument();
  expect(screen.getByText(messages.Onboarding.completeTitle)).toBeVisible();
});

it.each([[si, /\p{Script=Sinhala}/u], [ta, /\p{Script=Tamil}/u]] as const)("keeps native-script dashboard and handoff messages", (messages, script) => {
  for (const copy of [messages.Dashboard.catalogueUnavailable, messages.ExportReadiness.useDestination,
    messages.ExportConsultant.context.attach, messages.ExportConsultant.result.referencesWithheld]) {
    expect(copy).toMatch(script);
  }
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

it("uses owner totals independently of the catalogue page and shows selected product gaps and portfolio status", () => {
  const selected = { ...product, status: "active" as const, description: null, materials: [] };
  show("en", en, {}, {
    catalogue: { items: [selected], next_cursor: "more" }, portfolio: "published", selected, destination: "GBR",
    summary: { catalogue: [
      { category: "accessory", status: "active", count: 7 },
      { category: "accessory", status: "archived", count: 2 },
    ], studio: [], readiness: null, trade: null },
  });
  const summary = within(screen.getByText(en.ActorDashboard.totalProducts).closest("dl")!);
  expect(summary.getByText(en.ActorDashboard.totalProducts).nextElementSibling).toHaveTextContent("9");
  expect(summary.getByText(en.Dashboard.activeProducts).nextElementSibling).toHaveTextContent("7");
  expect(summary.getByText(en.ActorDashboard.archivedProducts).nextElementSibling).toHaveTextContent("2");
  expect(summary.getByText(en.Dashboard.portfolio.published)).toBeVisible();
  const guidance = within(screen.getByRole("region", { name: en.Dashboard.next }));
  expect(guidance.getByText(en.Dashboard.fields.materials)).toBeVisible();
  expect(guidance.getByRole("link", { name: en.Workspace.readiness })).toHaveAttribute("href", `/products/${selected.id}/export-readiness?destination=GB`);
  expect(guidance.getByRole("link", { name: en.Dashboard.capabilities.pricing })).toHaveAttribute("href", `/products/${selected.id}/market-intelligence?destination=GBR&view=pricing`);
  expect(guidance.queryByText(en.Workspace.upcoming)).not.toBeInTheDocument();
  expect(screen.queryByText(/revenue|customer count|readiness score|market demand/i)).not.toBeInTheDocument();
});
