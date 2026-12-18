import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReadinessWorkspace } from "@/features/export-readiness/workspace";
import { ReadinessFailure } from "@/features/export-readiness/client";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { alternate, assessment, availability, input, product } from "../fixtures/export-readiness";

const { load, submit, search } = vi.hoisted(() => ({ load: vi.fn(), submit: vi.fn(), search: vi.fn() }));
vi.mock("@/features/export-readiness/client", async (importOriginal) => ({
  ...await importOriginal<object>(), readAvailability: load, submitAssessment: submit,
}));
vi.mock("@/features/export-consultant/server/product-actions", () => ({ searchConsultantProducts: search }));
const t = en.ExportReadiness;

function workspace(locale: "en" | "si" | "ta" = "en", initial = false, suggestedTarget = "") {
  const messages = { en, si, ta }[locale];
  return render(<NextIntlClientProvider locale={locale} messages={{ ExportReadiness: messages.ExportReadiness, Enhancements: messages.Enhancements, Accessibility: messages.Accessibility }}>
    <ReadinessWorkspace initialProducts={[product, alternate]} initialCursor={null} initialProduct={initial ? product : undefined}
      consultantLabel={messages.ExportConsultant.productEntry} suggestedTarget={suggestedTarget} />
  </NextIntlClientProvider>);
}
const selectProduct = (id: string = product.id) => fireEvent.change(screen.getByLabelText(t.product), { target: { value: id } });
const selectMarket = (id = "EU") => fireEvent.change(screen.getByLabelText(t.destination), { target: { value: id } });

afterEach(() => vi.resetAllMocks());

describe("readiness workspace", () => {
  it("offers a destination only once the current product availability permits the hint", async () => {
    load.mockResolvedValue(availability());
    workspace("en", true, "EU");
    const useHint = await screen.findByRole("button", { name: "Use suggested destination: European Union" });
    expect(screen.getByLabelText(t.destination)).toHaveValue("");
    fireEvent.click(useHint);
    expect(screen.getByLabelText(t.destination)).toHaveValue("EU");
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: en.ExportConsultant.productEntry })).toHaveAttribute("href", `/export-consultant?productId=${product.id}&destination=EU`);
  });

  it("loads availability before assessment, submits authoritative revisions, and renders score and coverage separately", async () => {
    load.mockResolvedValue(availability());
    submit.mockResolvedValue(assessment());
    workspace();
    expect(screen.getByRole("button", { name: t.assess })).toBeDisabled();
    selectProduct();
    await screen.findByText(t.businessRevision);
    selectMarket();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    expect(await screen.findByText(t.readinessStatus.provisional)).toBeVisible();
    expect(submit).toHaveBeenCalledWith(product.id, input, expect.any(AbortSignal));
    expect(screen.getByText(t.score)).toBeVisible();
    expect(screen.getByText(t.coverage)).toBeVisible();
    expect(screen.getAllByText("93.55%")).toHaveLength(2);
    expect(screen.getByText(/European Union · Regulatory assessment withheld/)).toBeVisible();
    expect(screen.getByText(t.marketReason.RIGHTS_UNCLEARED)).toBeVisible();
    expect(screen.getByText(t.criteria.FUL_MAKE_TIME).closest("li")).toHaveTextContent(t.criterionState.not_applicable);
  });

  it.each(["en", "si", "ta"] as const)("shows a generic verification action without a finding in %s", async (locale) => {
    const messages = { en, si, ta }[locale].ExportReadiness;
    const fixture = assessment();
    load.mockResolvedValue(availability());
    submit.mockResolvedValue({
      ...fixture,
      market: { ...fixture.market, status: "insufficient_evidence", reasons: ["EVIDENCE_MISSING"], requirements: [] },
      actions: fixture.actions.map((row) => row.source.kind === "market_scope"
        ? { ...row, message_key: "export_readiness.market_actions.insufficient_evidence" } : row),
    });
    workspace(locale, true);
    await screen.findByText(messages.businessRevision);
    fireEvent.change(screen.getByLabelText(messages.destination), { target: { value: "EU" } });
    fireEvent.click(screen.getByRole("button", { name: messages.assess }));
    expect(await screen.findByText(messages.insufficientAction)).toBeVisible();
    expect(screen.queryByRole("link", { name: messages.viewSource })).not.toBeInTheDocument();
  });

  it("renders all criteria and actual limitations, related sources, and prerequisites in backend order", async () => {
    load.mockResolvedValue(availability());
    submit.mockResolvedValue(assessment({ ...input, target_jurisdiction: "GB" }, product.id, true));
    workspace("en", true);
    await screen.findByText(t.businessRevision);
    selectMarket("GB");
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    await screen.findByText(/United Kingdom · Outside supported scope/);
    const breakdown = screen.getByRole("region", { name: t.breakdown });
    expect(breakdown.querySelectorAll("details")).toHaveLength(6);
    expect(breakdown.querySelectorAll("li")).toHaveLength(18);
    for (const id of ["PRD_ACTIVE", "PRD_DESCRIPTION", "PRD_MATERIAL", "FUL_OFFER"] as const) {
      expect(within(breakdown).getByText(t.criteria[id]).closest("li")).toHaveTextContent(
        { PRD_ACTIVE: "Unmet", PRD_DESCRIPTION: "Outdated", PRD_MATERIAL: "Conflicting", FUL_OFFER: "Unknown" }[id]);
    }
    const score = screen.getByText(t.score).parentElement!;
    expect(within(score).getByText(t.readinessStatus.withheld)).toBeVisible();
    expect(within(score).queryByText("0%")).not.toBeInTheDocument();
    const plan = screen.getByRole("region", { name: t.actionHeading });
    const combined = within(plan).getByText(t.combinedFinance).closest("li")!;
    fireEvent.click(within(combined).getByText(t.actionSources));
    expect(within(combined).getByText(t.relatedSources)).toBeVisible();
    expect(within(combined).getByText(t.criteria.FIN_PRICE)).toBeVisible();
    expect(within(combined).getByText(t.criteria.FIN_COST)).toBeVisible();
    expect(within(plan).getByText(t.prerequisites).nextElementSibling?.querySelector("a")).toHaveAttribute("href", "#readiness:FUL_OFFER:collect");
    expect(plan.querySelectorAll("ol > li")[0].id).toBe("readiness:FUL_OFFER:collect");
  });

  it("requires refresh, explicit confirmation and another action after a revision conflict", async () => {
    load.mockResolvedValueOnce(availability()).mockResolvedValueOnce(availability(product.id, 7));
    submit.mockRejectedValueOnce(new ReadinessFailure("PRODUCT_VERSION_CONFLICT"))
      .mockResolvedValueOnce(assessment({ expected_business_revision: 3, expected_product_revision: 7 }));
    workspace("en", true);
    await screen.findByText(t.businessRevision);
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    expect(await screen.findByRole("alert")).toHaveTextContent(t.errors.PRODUCT_VERSION_CONFLICT);
    fireEvent.click(screen.getByRole("button", { name: t.refresh }));
    await screen.findByText(t.reviewRevision);
    expect(screen.getByRole("button", { name: t.assess })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: t.confirm }));
    expect(submit).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    await screen.findByText(t.score);
    expect(submit.mock.calls[1][1].expected_product_revision).toBe(7);
  });

  it("discards a late result after a destination change and cancels explicit requests", async () => {
    let release!: (value: unknown) => void;
    load.mockResolvedValue(availability());
    submit.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; })).mockImplementationOnce(() => new Promise(() => {}));
    workspace("en", true);
    await screen.findByText(t.businessRevision);
    selectMarket();
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    const oldSignal = submit.mock.calls[0][2];
    selectMarket("GB");
    expect(oldSignal.aborted).toBe(true);
    await act(async () => release(assessment()));
    expect(screen.queryByText(t.score)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.assess }));
    fireEvent.click(screen.getByRole("button", { name: t.cancel }));
    expect(submit.mock.calls[1][2].aborted).toBe(true);
    expect(screen.getByText(t.cancelled)).toBeVisible();
  });

  it("ignores late availability from a different product", async () => {
    let release!: (value: unknown) => void;
    load.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; })).mockResolvedValueOnce(availability(alternate.id, 6));
    workspace();
    selectProduct();
    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
    selectProduct(alternate.id);
    await screen.findByText("6");
    expect(load.mock.calls[0][1].aborted).toBe(true);
    await act(async () => release(availability()));
    expect(screen.queryByText("5")).not.toBeInTheDocument();
  });

  it.each([["si", si], ["ta", ta]] as const)("shows localized malformed-response errors in %s", async (locale, messages) => {
    load.mockResolvedValue(availability());
    submit.mockRejectedValue(new ReadinessFailure("MALFORMED_RESPONSE"));
    workspace(locale, true);
    await screen.findByText(messages.ExportReadiness.businessRevision);
    fireEvent.click(screen.getByRole("button", { name: messages.ExportReadiness.assess }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.ExportReadiness.errors.MALFORMED_RESPONSE);
  });
});
