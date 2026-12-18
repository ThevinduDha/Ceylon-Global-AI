import { NextIntlClientProvider } from "next-intl";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { PublicationApproval, PublicationManagement } from "@/features/portfolio/publication-controls";
import { publicPortfolioSchema, type Portfolio } from "@/features/portfolio/portfolio-contract";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace: vi.fn(), prefetch: vi.fn() }),
}));

const t = en.Publication;
const slug = "artisan-0000000000000000";
const time = "2026-12-08T12:00:00Z";
const asset = "10000000-0000-4000-8000-000000000001";
const saved: Portfolio = {
  id: asset, revision: 2, created_at: time, updated_at: time,
  title: "Indigo", introduction: "Woven pieces", cover_image_id: null, items: [],
  publication: { slug, published_at: time, has_unpublished_changes: true },
};

function provider(children: React.ReactNode) {
  return render(<NextIntlClientProvider locale="en" messages={{
    Publication: t, ProductEditor: en.ProductEditor, Accessibility: en.Accessibility, Enhancements: en.Enhancements,
  }}>{children}</NextIntlClientProvider>);
}

afterEach(() => { vi.restoreAllMocks(); refresh.mockClear(); });

it("makes current, updated and unsaved states actionable", () => {
  provider(<PublicationManagement saved={saved} dirty={false} blocked={false} onUpdate={vi.fn()} />);
  expect(screen.getByText(t.changes)).toBeVisible();
  expect(screen.getByRole("link", { name: t.reviewUpdate })).toHaveAttribute("href", "/portfolio/preview");
  expect(screen.getByRole("link", { name: t.view })).toHaveAttribute("href", "/showcase/" + slug);
});

it("requires saving before reviewing publication", () => {
  provider(<PublicationManagement saved={saved} dirty blocked onUpdate={vi.fn()} />);
  expect(screen.getByText(t.saveFirst)).toBeVisible();
  expect(screen.queryByRole("link", { name: t.reviewUpdate })).toBeNull();
});

it("copies a same-origin public link", async () => {
  const user = userEvent.setup();
  const copied = vi.spyOn(navigator.clipboard, "writeText");
  provider(<PublicationManagement saved={saved} dirty={false} blocked={false} onUpdate={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: t.copy }));
  expect(copied).toHaveBeenCalledWith(new URL("/showcase/" + slug, window.location.origin).href);
  expect(await screen.findByText(t.copied)).toBeVisible();
});

it("shares only the current published showcase, including when a private update exists", async () => {
  const user = userEvent.setup();
  const copied = vi.spyOn(navigator.clipboard, "writeText");
  const view = provider(<PublicationManagement saved={saved} dirty={false} blocked={false} onUpdate={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: en.Enhancements.shareShowcase }));
  expect(copied).toHaveBeenCalledWith(new URL("/showcase/" + slug, window.location.origin).href);
  view.unmount();
  provider(<PublicationManagement saved={{ ...saved, publication: null }} dirty={false} blocked={false} onUpdate={vi.fn()} />);
  expect(screen.queryByRole("button", { name: en.Enhancements.shareShowcase })).toBeNull();
});

it("sends approval only after confirmation and requires a fresh preview on stale approval", async () => {
  const user = userEvent.setup();
  const request = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ error: { code: "PREVIEW_STALE" } }, { status: 409 }),
  );
  const token = "A".repeat(75);
  provider(<PublicationApproval revision={2} token={token} updating={false} />);
  await user.click(screen.getByRole("button", { name: t.approve }));
  expect(request).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: t.approve }));
  expect(request.mock.calls[0][0]).toBe("/api/portfolio/publish");
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ expected_revision: 2, approval_token: token });
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.PREVIEW_STALE);
  await user.click(screen.getByRole("button", { name: t.refreshPreview }));
  expect(refresh).toHaveBeenCalledOnce();
});

it("uses an authoritative read after an uncertain unpublish and accepts the current state", async () => {
  const user = userEvent.setup();
  const current = { ...saved, revision: 3, publication: null };
  const update = vi.fn();
  const request = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(Response.json(current));
  provider(<PublicationManagement saved={saved} dirty={false} blocked={false} onUpdate={update} />);
  await user.click(screen.getByRole("button", { name: t.unpublish }));
  expect(request).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: t.unpublish }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.SERVICE_UNAVAILABLE);
  expect(screen.queryByRole("button", { name: t.unpublish })).toBeNull();
  await user.click(screen.getByRole("button", { name: t.checkStatus }));
  expect(update).toHaveBeenCalledWith(current);
  expect(request.mock.calls[1][1]?.method).toBe("GET");
});

it("strictly limits public data and matches localization keys", () => {
  const image = { asset_id: asset, width: 420, height: 740, alt_text: null };
  const edition = { slug, title: "Loom", introduction: "Made by hand", business_name: "Studio", cover_image: image,
    items: [{ name: "Scarf", category: "accessory", craft_type: "handloom", image, description: null }] };
  expect(publicPortfolioSchema.safeParse(edition).success).toBe(true);
  expect(publicPortfolioSchema.safeParse({ ...edition, selling_price: "15.00" }).success).toBe(false);
  expect(publicPortfolioSchema.safeParse({ ...edition, cover_image: { ...image, height: 420 } }).success).toBe(false);
  for (const messages of [si, ta]) {
    expect(Object.keys(messages.Publication)).toEqual(Object.keys(en.Publication));
    expect(Object.keys(messages.Publication.errors)).toEqual(Object.keys(en.Publication.errors));
    expect(Object.keys(messages.Showcase)).toEqual(Object.keys(en.Showcase));
  }
});
