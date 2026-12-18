import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ShareLink } from "@/components/shared/share-link";
import { ReportButton } from "@/features/reports/report-button";
import { ReadinessResults } from "@/features/export-readiness/results";
import { assessment } from "../fixtures/export-readiness";
import { render } from "../render-with-intl";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import * as reportContract from "@/features/reports/contract";

afterEach(() => vi.restoreAllMocks());

it("shares the exact public item link through the native share sheet", async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }));
  try {
    render(<ShareLink href="/showcase/artisan-0123456789abcdef#piece-public" kind="product" />);
    fireEvent.click(screen.getByRole("button", { name: en.Enhancements.shareProduct }));
    expect(await screen.findByText(en.Enhancements.shared)).toBeVisible();
    expect(share).toHaveBeenCalledWith({ url: new URL("/showcase/artisan-0123456789abcdef#piece-public", location.origin).href });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("copies the published showcase link when native share is unavailable", async () => {
  const user = userEvent.setup();
  const clipboard = vi.spyOn(navigator.clipboard, "writeText");
  render(<ShareLink href="/showcase/artisan-0123456789abcdef" kind="showcase" />);
  await user.click(screen.getByRole("button", { name: en.Enhancements.shareShowcase }));
  expect(await screen.findByText(en.Enhancements.copied)).toBeVisible();
  expect(clipboard).toHaveBeenCalledWith(new URL("/showcase/artisan-0123456789abcdef", location.origin).href);
});

it("shows a localized report failure without attempting an invalid download", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 403 }));
  render(<ReportButton title="Fixture" buildReport={() => ({ kind: "data-quality", title: "Fixture", subtitle: "Fixture", metrics: [], sections: [], notes: [] })} />);
  fireEvent.click(screen.getByRole("button", { name: en.Enhancements.download }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: en.Enhancements.downloadPdf }));
  expect(await screen.findByText(en.Enhancements.downloadError)).toBeVisible();
});

it("defaults to the site language, downloads independently and prevents duplicate requests", async () => {
  const user = userEvent.setup();
  let complete!: (response: Response) => void;
  const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  const download = vi.spyOn(reportContract, "downloadFile").mockImplementation(() => {});
  render(<ReportButton title={si.Enhancements.quality} buildReport={(_, messages) => ({
    kind: "data-quality", title: messages.Enhancements.quality, subtitle: "Fixture", metrics: [], sections: [], notes: [],
  })} />, "si");
  const trigger = screen.getByRole("button", { name: si.Enhancements.download });
  await user.click(trigger);
  const dialog = within(await screen.findByRole("dialog", { name: si.Enhancements.quality }));
  expect(dialog.getByRole("radio", { name: /^Sinhala/ })).toBeChecked();
  await user.click(dialog.getByRole("radio", { name: /^Tamil/ }));
  const action = dialog.getByRole("button", { name: si.Enhancements.downloadPdf });
  await user.click(action);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({ locale: "ta", title: ta.Enhancements.quality, subtitle: "Fixture" });
  expect(action).toBeDisabled();
  expect(dialog.getByRole("button", { name: si.Enhancements.cancelReport })).toBeDisabled();
  fireEvent.click(action);
  expect(fetcher).toHaveBeenCalledTimes(1);
  complete(new Response(new Uint8Array([37, 80, 68, 70]), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="quality-ta.pdf"' } }));
  expect(await screen.findByText(si.Enhancements.downloaded)).toBeVisible();
  expect(download).toHaveBeenCalledWith(expect.objectContaining({ size: 4, type: "application/pdf" }), "quality-ta.pdf");
  await user.click(trigger);
  expect(within(await screen.findByRole("dialog")).getByRole("radio", { name: /^Sinhala/ })).toBeChecked();
  await user.click(screen.getByRole("button", { name: si.Enhancements.cancelReport }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("includes each authorized readiness citation in its own report row", async () => {
  const result = assessment();
  const references = Array.from({ length: 8 }, (_, index) => ({
    source_key: "fictional", edition: "fixture-v1", locator: "Article " + (index + 1),
    reference_url: "https://example.com/" + "a".repeat(450) + index,
  }));
  const report = {
    ...result,
    actions: result.actions.filter(action => action.source.kind !== "market_scope"),
    market: {
      ...result.market!, status: "limited_assessment" as const, reasons: ["LIMITED_EU_SCOPE" as const],
      requirements: [{
        id: "fictional_label_control", jurisdiction: "EU" as const, state: "documented_satisfied" as const,
        needed_evidence: [], missing_evidence: [], reasons: [], provenance: references[0], supporting_sources: references.slice(1),
        message_key: "export_readiness.requirements.fictional_label_control.documented_satisfied",
      }],
    },
  };
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 403 }));
  render(<ReadinessResults assessment={report} productName="Fictional scarf" />);
  fireEvent.click(screen.getByRole("button", { name: en.Enhancements.download }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: en.Enhancements.downloadPdf }));
  await screen.findByText(en.Enhancements.downloadError);
  const payload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
  const section = payload.sections.find((row: { title: string }) => row.title === en.ExportReadiness.approvedSources);
  expect(section.rows.map((row: string[]) => row[2])).toEqual(references.map(source => source.reference_url));
});
