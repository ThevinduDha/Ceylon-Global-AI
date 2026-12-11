import { useCallback, useEffect, useRef, useState } from "react";
import { ReadinessFailure, readAvailability, submitAssessment } from "./client";
import type { Assessment, Availability, ReadinessError } from "./contract";

type Context =
  | { kind: "initial" | "loading" }
  | { kind: "ready" | "review"; data: Availability }
  | { kind: "error"; code: ReadinessError; reconfirm: boolean };
type Result =
  | { kind: "initial" | "pending" | "cancelled" }
  | { kind: "ready"; data: Assessment }
  | { kind: "error"; code: ReadinessError };
const stale = (code: ReadinessError) => code === "BUSINESS_VERSION_CONFLICT" || code === "PRODUCT_VERSION_CONFLICT";
const errorCode = (error: unknown) => error instanceof ReadinessFailure ? error.code : "MALFORMED_RESPONSE";

export function useReadiness(productId?: string) {
  const [context, setContext] = useState<Context>({ kind: "initial" });
  const [result, setResult] = useState<Result>({ kind: "initial" });
  const [target, setTarget] = useState("");
  const active = useRef<AbortController | null>(null);
  const abort = useCallback(() => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
  }, []);
  const reset = useCallback(() => {
    abort();
    setResult({ kind: "initial" });
    setContext({ kind: "initial" });
    setTarget("");
  }, [abort]);

  const load = useCallback(async (id: string, reconfirm: boolean) => {
    abort();
    setContext({ kind: "loading" });
    setResult({ kind: "initial" });
    const controller = new AbortController();
    active.current = controller;
    try {
      const data = await readAvailability(id, controller.signal);
      if (active.current !== controller) return;
      setTarget((selected) => data.market_options.some((row) => row.jurisdiction === selected) ? selected : "");
      setContext({ kind: reconfirm ? "review" : "ready", data });
    } catch (error) {
      if (active.current === controller) setContext({ kind: "error", code: errorCode(error), reconfirm });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, [abort]);

  useEffect(() => {
    if (!productId) return;
    // Refresh context on a browser history restore without restoring an old result.
    const restore = (event: PageTransitionEvent) => { if (event.persisted) void load(productId, true); };
    const initial = window.setTimeout(() => void load(productId, false), 0);
    window.addEventListener("pageshow", restore);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("pageshow", restore);
      abort();
    };
  }, [abort, load, productId]);

  async function assess() {
    if (!productId || context.kind !== "ready" || context.data.product_id !== productId ||
      context.data.readiness_scope !== "pilot" || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setResult({ kind: "pending" });
    try {
      const data = await submitAssessment(productId, {
        expected_business_revision: context.data.business_revision, expected_product_revision: context.data.product_revision,
        ...(target ? { target_jurisdiction: target } : {}),
      }, controller.signal);
      if (active.current === controller) setResult({ kind: "ready", data });
    } catch (error) {
      if (active.current !== controller) return;
      const code = errorCode(error);
      if (stale(code) || ["RESOURCE_NOT_FOUND", "AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED"].includes(code)) {
        setContext({ kind: "error", code, reconfirm: stale(code) });
        setResult({ kind: "initial" });
      } else setResult({ kind: "error", code });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return {
    context, result, target, assess, reset,
    selectTarget(value: string) { abort(); setTarget(value); setResult({ kind: "initial" }); },
    refresh() { if (productId) void load(productId, context.kind === "error" && context.reconfirm); },
    confirm() { if (context.kind === "review") setContext({ ...context, kind: "ready" }); },
    cancel() { abort(); setResult({ kind: "cancelled" }); },
  };
}
