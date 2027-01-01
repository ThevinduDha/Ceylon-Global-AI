import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { operatorSummary } from "@/features/dashboard/actor-contract";
import { OperatorOverview } from "@/features/dashboard/operator-dashboard";

it.each([["en", en], ["si", si], ["ta", ta]] as const)("distinguishes configured AI, deterministic guidance and disabled drafts in %s", (locale, messages) => {
  const data = operatorSummary.parse({ as_of: "2027-01-01T00:00:00Z", sources: [], ingestion: [], quality: [], market: [], knowledge: [],
    trade: { rows: 0, available: 0, last_retrieved: null }, vision: "gemini", consultant: "deterministic", portfolio: "disabled", api: "responding" });
  render(<NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC"><OperatorOverview data={data} view="overview" /></NextIntlClientProvider>);
  const runtime = within(screen.getByRole("region", { name: messages.ActorDashboard.runtime }));
  expect(runtime.getByText(messages.ActorDashboard.runtimeValue.gemini)).toBeVisible();
  expect(runtime.getByText(messages.ActorDashboard.runtimeValue.deterministic)).toBeVisible();
  expect(runtime.getByText(messages.ActorDashboard.runtimeValue.disabled)).toBeVisible();
  expect(runtime.getByText(messages.ActorDashboard.portfolioDescription)).toBeVisible();
  expect(runtime.getByText(messages.ActorDashboard.runtimeScope)).toBeVisible();
});
