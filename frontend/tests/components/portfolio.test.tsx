import { NextIntlClientProvider } from "next-intl";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import { PortfolioEditor } from "@/features/portfolio/portfolio-editor";
import { contactSchema, inputSchema, previewSchema, type Portfolio, type PortfolioChoice } from "@/features/portfolio/portfolio-contract";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

const [one, two, image] = ["10000000", "20000000", "30000000"].map((prefix) => prefix + "-0000-4000-8000-000000000001");
const choices: Record<string, PortfolioChoice> = {
  [one]: { id: one, name: "Cloth", category: "accessory", images: [{ id: image, alt_text: "Woven detail" }] },
  [two]: { id: two, name: "Scarf", category: "accessory", images: [] },
};
const initial: Portfolio = {
  id: one, created_at: "2026-12-08T10:00:00Z", updated_at: "2026-12-08T10:00:00Z", revision: 1,
  publication: null, title: null, introduction: null, cover_image_id: null, items: [],
};
const translations = en.Portfolio;

function editor(draft: Portfolio | null, products = [one, two]) {
  return render(<NextIntlClientProvider locale="en" messages={{
    Portfolio: translations, Products: en.Products, Publication: en.Publication,
    ProductEditor: en.ProductEditor, Accessibility: en.Accessibility, Enhancements: en.Enhancements,
  }}>
    <PortfolioEditor initial={draft} choices={choices} candidates={products} next={null} search="" />
  </NextIntlClientProvider>);
}

it("requests a controlled description after confirmation and keeps it out of the saved draft until the owner acts", async () => {
  const t = translations.assistance;
  const user = userEvent.setup();
  const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({
    language: "ta", description: "பத்திக் துணிகள் தயாரிக்கிறோம்.",
  }));
  try {
    editor(initial);
    await user.click(screen.getByText(t.title, { exact: true }));
    expect(screen.getByRole("button", { name: t.generate })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(t.language), "ta");
    await user.selectOptions(screen.getByLabelText(t.craft), "batik");
    await user.click(screen.getByLabelText(t.confirm));
    await user.click(screen.getByRole("button", { name: t.generate }));
    expect(await screen.findByText("பத்திக் துணிகள் தயாரிக்கிறோம்.")).toHaveAttribute("lang", "ta");
    expect(screen.getByLabelText(translations.introduction)).toHaveValue("");
    expect(mock.mock.calls).toHaveLength(1);
    expect(mock.mock.calls[0][0]).toBe("/api/portfolio/description");
    await user.click(screen.getByRole("button", { name: t.use }));
    expect(screen.getByLabelText(translations.introduction)).toHaveValue("பத்திக் துணிகள் தயாரிக்கிறோம்.");
    expect(screen.getByRole("button", { name: translations.save })).toBeEnabled();
    expect(mock.mock.calls).toHaveLength(1);
  } finally { mock.mockRestore(); }
});

it("rejects unsafe or misleading contact links and clears the saved contact on explicit save", async () => {
  expect(contactSchema.safeParse({ instagram: "https://instagram.com.example.test/fake" }).success).toBe(false);
  expect(contactSchema.safeParse({ website: "https://secret@example.test" }).success).toBe(false);
  expect(contactSchema.safeParse({ website: "javascript:alert(1)" }).success).toBe(false);
  const draft = { ...initial, contact: { email: "studio@example.test", website: "https://example.test" } };
  const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ...initial, revision: 2 }));
  try {
    const user = userEvent.setup();
    editor(draft);
    await user.clear(screen.getByLabelText(translations.contact.email));
    await user.clear(screen.getByLabelText(translations.contact.website));
    await user.click(screen.getByRole("button", { name: translations.save }));
    expect(await screen.findByText(translations.saved)).toBeVisible();
    expect(JSON.parse(String(mock.mock.calls[0][1]?.body)).portfolio.contact).toBeNull();
  } finally { mock.mockRestore(); }
});

it("shows explicit initialization and a no-eligible picker", async () => {
  const view = editor(null);
  expect(screen.getByRole("button", { name: translations.initialize })).toBeVisible();
  view.unmount();
  editor(initial, []);
  await userEvent.click(screen.getByText(translations.pickProducts, { exact: true }));
  expect(screen.getByText(translations.noEligible)).toBeVisible();
});

it("announces initialization in progress until the authorized draft arrives", async () => {
  const user = userEvent.setup();
  let respond!: (response: Response) => void;
  const mock = vi.spyOn(globalThis, "fetch").mockReturnValueOnce(new Promise((resolve) => { respond = resolve; }));
  try {
    editor(null);
    const initialize = screen.getByRole("button", { name: translations.initialize });
    await user.click(initialize);
    expect(initialize).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(translations.working);
    respond(Response.json(initial, { status: 201 }));
    expect(await screen.findByRole("link", { name: en.Publication.review })).toBeVisible();
  } finally { mock.mockRestore(); }
});

it("requires explicit consent for the published edition and preserves its direct link on opt-out", async () => {
  const t = en.Publication;
  const publication = { slug: "artisan-1234567890abcdef", published_at: initial.created_at,
    has_unpublished_changes: false, discoverable: false };
  const mock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ ...initial, revision: 3, publication: { ...publication, discoverable: true } }))
    .mockResolvedValueOnce(Response.json({ ...initial, revision: 4, publication }));
  try {
    const user = userEvent.setup();
    editor({ ...initial, revision: 2, publication });
    await user.click(screen.getByRole("button", { name: t.startDiscovery }));
    expect(mock).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(t.discoveryConfirm);
    await user.click(within(dialog).getByRole("button", { name: t.startDiscovery }));
    await user.click(await screen.findByRole("button", { name: t.stopDiscovery }));
    await screen.findByRole("button", { name: t.startDiscovery });
    expect(mock.mock.calls.map(([url, request]) => [url, JSON.parse(String(request?.body))])).toEqual([
      ["/api/portfolio/discovery", { expected_revision: 2, discoverable: true }],
      ["/api/portfolio/discovery", { expected_revision: 3, discoverable: false }],
    ]);
    expect(screen.getByRole("link", { name: t.view })).toHaveAttribute("href", "/showcase/" + publication.slug);
  } finally { mock.mockRestore(); }
});

it("adds, orders, chooses a photo and cover, and clears the cover on removal", async () => {
  editor(initial);
  const user = userEvent.setup();
  await user.click(screen.getByText(translations.pickProducts, { exact: true }));
  await user.click(screen.getByRole("button", { name: "Add Cloth" }));
  await user.click(screen.getByRole("button", { name: "Add Scarf" }));
  await user.selectOptions(screen.getByLabelText("Photograph for Cloth"), image);
  await user.click(screen.getAllByRole("button", { name: translations.chooseCover })[0]);
  expect(screen.getAllByRole("button", { name: translations.chooseCover })[0]).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("button", { name: "Move Scarf earlier" }));
  expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Scarf", "Cloth"]);
  await user.click(screen.getByRole("button", { name: "Remove Cloth" }));
  expect(screen.getByText(translations.coverEmpty)).toBeVisible();
});

it("preserves changes until the user confirms explicit conflict recovery", async () => {
  editor(initial);
  const mock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ error: { code: "PORTFOLIO_VERSION_CONFLICT" } }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ ...initial, title: "Another tab", revision: 2 }))
    .mockResolvedValueOnce(Response.json({ ...initial, title: "My edits", revision: 3 }));
  try {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(translations.titleField), "My edits");
    await user.click(screen.getByRole("button", { name: translations.save }));
    expect(await screen.findByRole("alert")).toHaveTextContent(translations.errors.PORTFOLIO_VERSION_CONFLICT);
    expect(screen.getByRole("button", { name: translations.save })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: translations.reviewSaved }));
    expect(await screen.findByText("Another tab")).toBeVisible();
    await user.click(screen.getByRole("button", { name: translations.keepDraft }));
    expect(screen.getByLabelText(translations.titleField)).toHaveValue("My edits");
    await user.click(screen.getByRole("button", { name: translations.save }));
    expect(JSON.parse(String(mock.mock.calls[2][1]?.body)).expected_revision).toBe(2);
  } finally { mock.mockRestore(); }
});

it("matches message keys and substitutions and rejects unapproved preview fields", () => {
  function shape(messages: object): string[] {
    return Object.entries(messages).sort(([a],[b]) => a.localeCompare(b)).flatMap(([key,value]) =>
      typeof value === "string" ? [key + (value.match(/\{\w+\}/g) ?? []).sort().join("")] : [key, ...shape(value)]);
  }
  expect(shape(si.Portfolio)).toEqual(shape(en.Portfolio));
  expect(shape(ta.Portfolio)).toEqual(shape(en.Portfolio));
  expect(shape(si.Directory)).toEqual(shape(en.Directory));
  expect(shape(ta.Directory)).toEqual(shape(en.Directory));
  expect(shape(si.Publication)).toEqual(shape(en.Publication));
  expect(shape(ta.Publication)).toEqual(shape(en.Publication));
  expect(inputSchema.safeParse({ title: null, introduction: null, cover_image_id: image, items: [] }).success).toBe(false);
  const preview = { revision: 1, candidate: { title: null, introduction: null, business_name: "Atelier", cover_image: null, items: [] },
    issues: [{ code: "TITLE_REQUIRED" }], approval_token: null, expires_at: null };
  expect(previewSchema.safeParse(preview).success).toBe(true);
  expect(previewSchema.safeParse({ ...preview, candidate: { ...preview.candidate, production_cost: "12.00" } }).success).toBe(false);
});
