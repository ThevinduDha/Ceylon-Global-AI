import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useRef } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { useConsultation } from "@/features/export-consultant/use-consultation";
import { ConsultationResultPanel } from "@/features/export-consultant/result";
import { ExportConsultantWorkspace } from "@/features/export-consultant/workspace";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { consultation, requestId } from "../fixtures/export-consultant";
import { product } from "../fixtures/export-readiness";

vi.mock("@/features/export-consultant/server/product-actions", () => ({
  refreshConsultantProduct: vi.fn(), searchConsultantProducts: vi.fn(),
}));

const send = vi.fn<typeof fetch>();

it.each([["en", en], ["si", si], ["ta", ta]] as const)("keeps dropdown names independent of their options in %s", (locale, messages) => {
  render(<NextIntlClientProvider locale={locale} messages={messages}>
    <ExportConsultantWorkspace initialContext={{ kind: "none" }} messages={{ en, si, ta }} />
  </NextIntlClientProvider>);
  expect(screen.getByRole("combobox", { name: messages.ExportConsultant.context.target })).toHaveAttribute("id", "consultation-target");
  expect(screen.getByRole("combobox", { name: messages.ExportConsultant.context.language })).toHaveAttribute("id", "consultation-language");
});
const older = { question: "First fictional question" };
const newer = { question: "Second fictional question" };

function deferred() {
  let deliver!: (response: Response) => void;
  send.mockImplementationOnce(() => new Promise((resolve) => { deliver = resolve; }));
  return (response: Response) => deliver(response);
}

beforeEach(() => { vi.stubGlobal("fetch", send); send.mockReset(); });

it("aborts on context change, deduplicates submissions and ignores an obsolete result", async () => {
  const oldReply = deferred();
  const newReply = deferred();
  const { result } = renderHook(useConsultation);
  act(() => { void result.current.run(older); void result.current.run(older); });
  expect(send).toHaveBeenCalledOnce();
  act(() => { result.current.clear(); void result.current.run(newer); });
  expect(send.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await act(async () => newReply(Response.json(consultation(newer, "insufficient_evidence"))));
  await act(async () => oldReply(Response.json(consultation(older))));
  expect(result.current.result).toMatchObject({ kind: "predefined", question: newer.question, response: { status: "insufficient_evidence" } });
});

it("keeps cancellation visible and aborts pending work on unmount", async () => {
  const reply = deferred();
  const last = deferred();
  const { result, unmount } = renderHook(useConsultation);
  act(() => { void result.current.run(older); });
  act(() => result.current.cancel());
  await act(async () => reply(Response.json(consultation(older))));
  expect(result.current.result).toEqual({ kind: "cancelled" });
  act(() => { void result.current.run(newer); });
  unmount();
  expect(send.mock.calls.map(([, init]) => init?.signal?.aborted)).toEqual([true, true]);
  last(Response.json(consultation(newer)));
});

it("renders generation unavailability in the explicitly requested response language", async () => {
  send.mockResolvedValueOnce(Response.json({ error: { code: "GENERATION_UNAVAILABLE" } }, { status: 503 }));
  function Result() {
    const { result, run } = useConsultation();
    const heading = useRef<HTMLHeadingElement>(null);
    return <>
      <button onClick={() => void run({ ...newer, response_language: "si" })}>Submit</button>
      <ConsultationResultPanel result={result} heading={heading} messages={{ en, si, ta }} review={() => {}} retry={() => {}} />
    </>;
  }
  render(<NextIntlClientProvider locale="en" messages={en}><Result /></NextIntlClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  const heading = await screen.findByRole("heading", { name: si.ExportConsultant.result.generation.title });
  expect(heading.closest("[lang]")).toHaveAttribute("lang", "si");
});

it("shows an unofficial local summary and its exact edition in the response language", async () => {
  const text = "பிரிவு 1 குறித்த கட்டுப்படுத்தப்பட்ட சோதனை உரை.";
  const articleUrl = "https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng";
  send.mockResolvedValueOnce(Response.json({
    request_id: requestId, mode: "local_generation", status: "answered", language: "ta",
    target_jurisdiction: "EU", product_context: null, model: "Qwen3.5-2B-Q4_K_M",
    retrieval: { mode: "lexical", policy_version: "export-retrieval-v2" },
    claims: [{ text, citation_ids: ["E1"] }],
    citations: [{ id: "E1", title: "Regulation (EU) No 1007/2011", edition: "02011R1007-20180215", provision: "Article 1",
      url: articleUrl, attribution: "European Union", license_url: "https://creativecommons.org/licenses/by/4.0/" }],
  }));
  const t = en.ExportConsultant;
  render(<NextIntlClientProvider locale="en" messages={en}>
    <ExportConsultantWorkspace initialContext={{ kind: "none" }} messages={{ en, si, ta }} />
  </NextIntlClientProvider>);
  fireEvent.change(screen.getByLabelText(t.context.language), { target: { value: "ta" } });
  fireEvent.change(screen.getByLabelText(t.composer.label), { target: { value: "Article 1 test" } });
  fireEvent.click(screen.getByRole("button", { name: t.composer.submit }));
  const heading = await screen.findByRole("heading", { name: ta.ExportConsultant.result.generated.title });
  expect(heading.closest("[lang]")).toHaveAttribute("lang", "ta");
  expect(screen.getByText(text)).toBeVisible();
  expect(screen.getByRole("link", { name: /02011R1007-20180215/ })).toHaveAttribute("href", articleUrl);
});

it("confirms suggested product and destination separately and sends the current revision", async () => {
  const t = en.ExportConsultant;
  send.mockImplementation(async (_url, init) => Response.json(consultation(JSON.parse(String(init?.body)), "out_of_scope")));
  render(<NextIntlClientProvider locale="en" messages={en}>
    <ExportConsultantWorkspace initialContext={{ kind: "ready", product }} suggestedTarget="FR" messages={{ en, si, ta }} />
  </NextIntlClientProvider>);
  fireEvent.change(screen.getByLabelText(t.composer.label), { target: { value: "Check destination coverage" } });
  const submit = screen.getByRole("button", { name: t.composer.submit });
  fireEvent.click(submit);
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByLabelText(t.context.target)).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: t.context.attach }));
  fireEvent.click(screen.getByRole("button", { name: "Use suggested destination: France" }));
  expect(screen.getByLabelText(t.context.target)).toHaveFocus();
  expect(screen.getByRole("link", { name: t.context.readiness })).toHaveAttribute("href", `/products/${product.id}/export-readiness?destination=FR`);
  fireEvent.click(submit);
  await screen.findByRole("heading", { name: t.result.outside.title });
  expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({
    target_jurisdiction: "FR", product_context: { product_id: product.id, expected_revision: product.revision },
  });
  fireEvent.click(screen.getByRole("button", { name: t.context.remove }));
  fireEvent.click(submit);
  await screen.findByRole("heading", { name: t.result.outside.title });
  expect(JSON.parse(String(send.mock.calls[1][1]?.body))).not.toHaveProperty("product_context");
});
