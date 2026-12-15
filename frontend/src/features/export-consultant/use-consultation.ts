import { useCallback, useEffect, useRef, useState } from "react";

import { ConsultationFailure, submitConsultation } from "./client";
import type { Article1Response, ConsultantError, ConsultantQuery, PredefinedResponse } from "./contract";
import type { HistorySaveStatus } from "./history-contract";

export type ConsultationResult =
  | { kind: "initial" | "cancelled" }
  | { kind: "pending"; question: string }
  | { kind: "predefined"; question?: string; response: PredefinedResponse; saveStatus?: HistorySaveStatus }
  | { kind: "generated"; question?: string; response: Article1Response; saveStatus?: HistorySaveStatus }
  | { kind: "error"; question: string; code: ConsultantError; language?: ConsultantQuery["response_language"] };

export function useConsultation() {
  const [result, setResult] = useState<ConsultationResult>({ kind: "initial" });
  const active = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    const request = active.current;
    active.current = null;
    request?.abort();
  }, []);
  useEffect(() => abort, [abort]);

  const clear = useCallback(() => {
    abort();
    setResult({ kind: "initial" });
  }, [abort]);

  const cancel = useCallback(() => {
    if (!active.current) return;
    abort();
    setResult({ kind: "cancelled" });
  }, [abort]);

  const run = useCallback(async (input: ConsultantQuery) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setResult({ kind: "pending", question: input.question });
    try {
      const { response, saveStatus } = await submitConsultation(input, controller.signal);
      if (active.current === controller) {
        if (response.mode === "local_generation") setResult({ kind: "generated", question: input.question, response, saveStatus });
        else setResult({ kind: "predefined", question: input.question, response, saveStatus });
      }
    } catch (error) {
      if (active.current === controller) {
        const code = error instanceof ConsultationFailure ? error.code : "MALFORMED_RESPONSE";
        setResult({ kind: "error", question: input.question, code,
          ...(code === "GENERATION_UNAVAILABLE" && input.response_language ? { language: input.response_language } : {}) });
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  return { result, run, clear, cancel };
}
