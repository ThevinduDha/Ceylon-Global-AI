import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useRef } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { useConsultation } from "@/features/export-consultant/use-consultation";
import { ConsultationResultPanel } from "@/features/export-consultant/result";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { consultation } from "../fixtures/export-consultant";

const send = vi.fn<typeof fetch>();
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
