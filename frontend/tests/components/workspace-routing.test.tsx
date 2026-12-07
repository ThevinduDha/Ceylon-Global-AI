import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import DashboardPage from "@/app/(application)/dashboard/page";
import OnboardingPage from "@/app/(application)/onboarding/page";
import { loadAccount } from "@/features/auth/server/account";

vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error("redirect " + path); },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) => namespace + "." + key,
  getMessages: async () => ({ Onboarding: {} }),
}));
vi.mock("@/features/auth/server/account", () => ({ loadAccount: vi.fn() }));
vi.mock("@/features/auth/components/auth-intl", () => ({ AuthIntl: "div" }));
vi.mock("@/features/auth/components/live-auth", () => ({ AccountLogoutItem: "div" }));
vi.mock("@/features/workspace/workspace-shell", () => ({
  WorkspaceShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  WorkspacePageHeading: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock("@/features/dashboard/business-overview", () => ({
  BusinessOverview: ({ displayName }: { displayName: string }) => <h1>{displayName}</h1>,
}));

const id = "fixture-user";
const profile = { id, full_name: "Synthetic artisan" };
const business = {
  id: "fixture-business",
  name: "Synthetic Loom",
  business_type: "small_business",
  business_stage: "selling",
  district_code: "galle",
  province_code: "southern",
  primary_craft: "batik",
  sales_channels: [],
  market_experience: null,
  objectives: [],
  created_at: "2026-12-07T08:00:00Z",
  updated_at: "2026-12-07T08:00:00Z",
  onboarding_completed_at: "2026-12-07T08:00:00Z",
  revision: 1,
} as const;

beforeEach(() => vi.clearAllMocks());

it.each([401, 403] as const)("redirects unauthenticated or ineligible dashboard requests (%i) to login", async (status) => {
  vi.mocked(loadAccount).mockResolvedValue({ status });
  await expect(DashboardPage()).rejects.toThrow("redirect /login");
  expect(loadAccount).toHaveBeenCalledTimes(1);
});

it("routes missing display profiles to account from either protected route", async () => {
  vi.mocked(loadAccount).mockResolvedValue({ status: 200, account: { id, profile: null, business: null, onboarding_status: "not_started" } });
  await expect(DashboardPage()).rejects.toThrow("redirect /account");
  await expect(OnboardingPage()).rejects.toThrow("redirect /account");
});

it("routes an incomplete business to onboarding", async () => {
  vi.mocked(loadAccount).mockResolvedValue({ status: 200, account: { id, profile, business: null, onboarding_status: "not_started" } });
  await expect(DashboardPage()).rejects.toThrow("redirect /onboarding");
});

it("renders only the completed dashboard and redirects revisited onboarding to it", async () => {
  vi.mocked(loadAccount).mockResolvedValue({ status: 200, account: {
    id, profile, business: { ...business, sales_channels: [], objectives: [] }, onboarding_status: "complete",
  } });
  render(await DashboardPage());
  expect(screen.getByRole("heading", { name: profile.full_name })).toBeVisible();
  await expect(OnboardingPage()).rejects.toThrow("redirect /dashboard");
});

it("offers a localized retry without private data when admission or the backend is unavailable", async () => {
  vi.mocked(loadAccount).mockResolvedValue({ status: 503 });
  render(await DashboardPage());
  expect(screen.getByRole("alert")).toHaveTextContent("Dashboard.unavailable");
  expect(screen.getByRole("link", { name: "Common.retry" })).toHaveAttribute("href", "/dashboard");
  expect(screen.queryByText(profile.full_name)).not.toBeInTheDocument();
});
