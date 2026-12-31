import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";

import { ProductStudio } from "@/features/products/studio/product-studio";
import type { Analysis, EmbeddingStatus } from "@/features/products/studio/studio-contract";
import en from "@/i18n/messages/en.json";
import { analysis, current, date, missing, product } from "../fixtures/product-studio";

const t = en.ProductStudio;
const changes = product.images[1].id;
const confirmedProduct = { ...product, revision: 4, colours: ["blue", "yellow"] };
const fetchApi = vi.fn<typeof fetch>();

it("requires explicit external-photo consent and sends the backend's processing notice", async () => {
  fetchApi.mockResolvedValueOnce(Response.json(analysis));
  show({ processing: { enabled: true, notice_version: "gemini-photo-v1", external: true } });
  const start = screen.getByRole("button", { name: t.analyzePhoto });
  expect(start).toBeDisabled();
  expect(fetchApi).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(t.externalConsent));
  expect(start).toBeEnabled();
  fireEvent.click(start);
  await waitFor(() => expect(fetchApi).toHaveBeenCalledOnce());
  const body = JSON.parse(String(fetchApi.mock.calls[0][1]?.body));
  expect(body).toMatchObject({ processing_notice_version: "gemini-photo-v1", external_processing_accepted: true });
});

function show(overrides: Partial<Parameters<typeof ProductStudio>[0]> = {}) {
  vi.stubGlobal("fetch", fetchApi);
  return render(<NextIntlClientProvider locale="en" timeZone="Asia/Colombo" messages={en}>
    <ProductStudio product={product} analysis={null} embeddings={missing} {...overrides} />
  </NextIntlClientProvider>);
}

function choose(field: string, value: string) {
  fireEvent.change(screen.getByLabelText("Review decision for " + field), { target: { value } });
}

it("keeps non-textile crafts editable without dispatching unqualified image inference", () => {
  show({ product: { ...product, category: "woodcraft", craft_type: "wood_carving" } });
  expect(screen.getAllByText(t.errors.outsidePilot)[0]).toBeVisible();
  expect(screen.getByRole("button", { name: t.analyzePhoto })).toBeDisabled();
  expect(screen.getByRole("link", { name: t.editManually })).toHaveAttribute("href", `/products/${product.id}/edit`);
  expect(fetchApi).not.toHaveBeenCalled();
});

afterEach(() => {
  fetchApi.mockReset();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("selects the private photo with the keyboard and disables duplicate requests while the analysis is pending", async () => {
  let complete: (response: Response) => void = () => { throw new Error("Request never started."); };
  fetchApi.mockImplementationOnce(() => new Promise<Response>((resolve) => { complete = resolve; }));
  show();
  const first = screen.getByRole("button", { name: "Select photo 1 for analysis" });
  fireEvent.keyDown(first, { key: "ArrowRight" });
  const second = screen.getByRole("button", { name: "Select photo 2 for analysis" });
  expect(second).toHaveFocus();
  expect(second).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByAltText("Study photo 2").getAttribute("src")).toContain("/images/" + changes);
  const button = screen.getByRole("button", { name: t.analyzePhoto });
  fireEvent.click(button);
  expect(screen.getByText(t.pending.analyze)).toBeVisible();
  expect(button).toBeDisabled();
  expect(second).toBeDisabled();
  fireEvent.click(button);
  expect(fetchApi).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetchApi.mock.calls[0][1]?.body as string)).toMatchObject({ image_id: changes, expected_revision: 3 });
  complete(Response.json({ ...analysis, image_id: changes }, { status: 201 }));
  await screen.findByRole("heading", { name: t.reviewTitle });
  expect(screen.getByText(t.qualityFlags.glare)).toBeVisible();
  expect(screen.getByText(t.vocabulary.Geometric)).toBeVisible();
});

it.each([
  [{ status: "archived" as const }, t.archived],
  [{ images: [], primary_image: null }, t.noPhotos],
])("explains ineligibility and prevents dispatch %#", (override, message) => {
  show({ product: { ...product, ...override } });
  expect(screen.getAllByText(message)[0]).toBeVisible();
  expect(screen.getByRole("button", { name: t.analyzePhoto })).toBeDisabled();
  expect(fetchApi).not.toHaveBeenCalled();
});

it("recovers a lost attempt with the same request key, then checks a running attempt by ID", async () => {
  const running = { ...analysis, state: "running", review_state: "unavailable", suggestions: undefined, allowed_actions: [], completed_at: null };
  fetchApi.mockRejectedValueOnce(new TypeError("connection lost")).mockResolvedValueOnce(Response.json(running, { status: 202 }))
    .mockImplementation(async (path) => Response.json(String(path).endsWith("/ai-embeddings") ? missing :
      String(path).endsWith(product.id) ? product : analysis));
  show();
  fireEvent.click(screen.getByRole("button", { name: t.analyzePhoto }));
  fireEvent.click(await screen.findByRole("button", { name: t.recoverAnalysis }));
  await screen.findByText(t.analysisRunning);
  expect(fetchApi.mock.calls[0][1]?.body).toBe(fetchApi.mock.calls[1][1]?.body);
  expect(new Headers(fetchApi.mock.calls[0][1]?.headers).get("Idempotency-Key"))
    .toBe(new Headers(fetchApi.mock.calls[1][1]?.headers).get("Idempotency-Key"));
  fireEvent.click(screen.getByRole("button", { name: t.checkAnalysis }));
  await screen.findByText(t.vocabulary.Geometric);
  expect(window.location.search).toBe("?analysis=" + analysis.id);
});

it("reopens a saved review by product when the original response and URL are gone", async () => {
  const saved: Analysis = { ...analysis, image_id: changes, review_revision: 1,
    review_decisions: { colours: { action: "reject" } } };
  fetchApi.mockImplementation(async (path) => Response.json(String(path).endsWith("/ai-embeddings") ? missing :
    String(path).endsWith(product.id) ? product : { latest_analysis: saved }));
  show({ recoveryPending: true, issue: { error: { code: "SERVICE_UNAVAILABLE" } } });
  expect(screen.queryByRole("button", { name: t.analyzePhoto })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: t.checkAnalysis }));
  await screen.findByRole("heading", { name: t.reviewTitle });
  expect(screen.getByRole("button", { name: "Select photo 2 for analysis" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("Review decision for " + en.Products.coloursLabel)).toHaveValue("reject");
  expect(window.location.search).toBe("?analysis=" + saved.id);
  expect(fetchApi.mock.calls.map(([, options]) => options?.method ?? "GET")).toEqual(["GET", "GET", "GET"]);
});

it("withholds a recovered review while the catalogue snapshots disagree", async () => {
  fetchApi.mockImplementation(async (path) => Response.json(String(path).endsWith("/ai-embeddings") ? missing :
    String(path).endsWith(product.id) ? product : { latest_analysis: { ...analysis, base_revision: 4 } }));
  show({ recoveryPending: true });
  fireEvent.click(screen.getByRole("button", { name: t.checkAnalysis }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.productChanged);
  expect(screen.queryByRole("heading", { name: t.reviewTitle })).not.toBeInTheDocument();
  expect(window.location.search).toBe("");
});

it("validates corrections, saves separately, previews the exact change and refreshes the embedding state after confirmation", async () => {
  const reviewed: Analysis = { ...analysis, review_revision: 1, review_decisions: {
    colours: { action: "accept" }, category: { action: "reject" }, pattern: { action: "correct", value: "Geometric" },
  } };
  const confirmed: Analysis = { ...reviewed, review_state: "confirmed", confirmed_revision: 4, confirmed_at: date,
    confirmed_values: { colours: { basis: "human_confirmed", source: "suggestion", value: ["blue", "yellow"] } }, allowed_actions: [] };
  const outdated: EmbeddingStatus = { ...missing, product_revision: 4, status: "stale" };
  fetchApi.mockResolvedValueOnce(Response.json(reviewed)).mockResolvedValueOnce(Response.json({ analysis: confirmed, product: confirmedProduct }))
    .mockResolvedValueOnce(Response.json(outdated)).mockResolvedValueOnce(Response.json(current.embeddings, { status: 201 }))
    .mockResolvedValueOnce(Response.json(current));
  show({ analysis });
  choose(en.Products.category, "reject");
  choose(en.Products.coloursLabel, "accept");
  choose(t.fields.pattern, "correct");
  expect(screen.getByText(t.chooseCorrection)).toBeVisible();
  expect(screen.getByRole("button", { name: t.saveReview })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Corrected value for Pattern"), { target: { value: "Geometric" } });
  expect(screen.getByRole("button", { name: t.openConfirm })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: t.saveReview }));
  await screen.findByText(t.reviewSaved);
  expect(JSON.parse(fetchApi.mock.calls[0][1]?.body as string)).toEqual({
    expected_review_revision: 0, decisions: reviewed.review_decisions,
  });
  const summary = screen.getByRole("region", { name: t.summaryTitle });
  expect(within(summary).getByText(t.outcomes.changed)).toBeVisible();
  expect(within(summary).getByText(t.outcomes.rejected)).toBeVisible();
  expect(within(summary).getByText("Blue and Yellow", { exact: false })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: t.openConfirm }));
  const dialog = screen.getByRole("dialog", { name: t.openConfirm });
  expect(fetchApi).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole("button", { name: t.applyConfirmation }));
  await screen.findByText("Confirmed at catalogue revision 4.");
  expect(await screen.findByText(t.embeddingStates.stale)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: t.refreshEmbeddings }));
  await waitFor(() => expect(screen.getByText(t.embeddingStates.current, { exact: true })).toBeVisible());
});

it("retains pending review decisions after a revision conflict", async () => {
  const updated: Analysis = { ...analysis, review_revision: 1, review_decisions: { pattern: { action: "reject" } } };
  fetchApi.mockResolvedValueOnce(Response.json({ error: { code: "REVIEW_VERSION_CONFLICT" } }, { status: 409 }))
    .mockImplementation(async (path) => Response.json(String(path).endsWith("/ai-embeddings") ? missing :
      String(path).endsWith(product.id) ? product : updated));
  show({ analysis });
  choose(en.Products.coloursLabel, "accept");
  fireEvent.click(screen.getByRole("button", { name: t.saveReview }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.reviewChanged);
  expect(screen.getByLabelText("Review decision for " + en.Products.coloursLabel)).toHaveValue("accept");
  fireEvent.click(screen.getByRole("button", { name: t.reloadReview }));
  await screen.findByText(t.reviewRecovered);
  expect(screen.getByLabelText("Review decision for " + en.Products.coloursLabel)).toHaveValue("accept");
  expect(screen.getByLabelText("Review decision for Pattern")).toHaveValue("reject");
});

it("blocks confirmation after a concurrent product edit and reloads the authoritative revision", async () => {
  const stale: Analysis = { ...analysis, review_state: "stale", stale_reason: "product_changed", allowed_actions: [] };
  fetchApi.mockResolvedValueOnce(Response.json({ error: { code: "PRODUCT_VERSION_CONFLICT" } }, { status: 409 }))
    .mockImplementation(async (path) => Response.json(String(path).endsWith("/ai-embeddings") ? { ...missing, product_revision: 4 } :
      String(path).endsWith(product.id) ? { ...product, revision: 4, description: "Concurrent edit" } : stale));
  show({ analysis });
  fireEvent.click(screen.getByRole("button", { name: t.openConfirm }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t.applyConfirmation }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.productChanged);
  expect(screen.getByRole("button", { name: t.openConfirm })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: t.refreshProduct }));
  expect(await screen.findByText("Catalogue revision 4")).toBeVisible();
  expect(screen.getByText(t.stale.product_changed)).toBeVisible();
  expect(screen.queryByRole("button", { name: t.openConfirm })).toBeNull();
});

it("preserves a current pair when a refresh is temporarily unavailable", async () => {
  const confirmed: Analysis = { ...analysis, review_state: "confirmed", confirmed_revision: 4, confirmed_at: date,
    confirmed_values: { colours: { basis: "human_confirmed", source: "suggestion", value: ["blue", "yellow"] } }, allowed_actions: [] };
  fetchApi.mockResolvedValueOnce(Response.json({ error: { code: "EMBEDDING_UNAVAILABLE" } }, { status: 503 }))
    .mockResolvedValueOnce(Response.json(current));
  show({ analysis: confirmed, product: { ...product, revision: 4 }, embeddings: current });
  fireEvent.click(screen.getByRole("button", { name: t.refreshEmbeddings }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.embeddingUnavailable);
  expect(screen.getByText(t.embeddingStates.current, { exact: true })).toBeVisible();
});
