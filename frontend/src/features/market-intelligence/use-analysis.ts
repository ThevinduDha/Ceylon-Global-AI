
import { useCallback, useEffect, useRef, useState } from "react";

import { fetchMarket, MarketError } from "./client";
import type { Input, Operation, Output } from "./contract";

export type Analysis<K extends Operation> = { pending?: boolean; data?: Output<K>; error?: string };

export function useAnalysis<K extends Operation>(productId: string, operation: K, stale: () => void) {
  const [state, setState] = useState<Analysis<K>>({});
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  const run = useCallback(async (input: Input<K>) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setState({ pending: true });
    try {
      const data = await fetchMarket(productId, operation, input, controller.signal);
      if (controller.signal.aborted) return;
      setState({ data });
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = error instanceof MarketError ? error.code : "SERVICE_UNAVAILABLE";
      if (code === "PRODUCT_VERSION_CONFLICT") stale();
      setState({ error: code });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, [operation, productId, stale]);

  return { ...state, run };
}
