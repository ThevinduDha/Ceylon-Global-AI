
import { matchesScope, operations, scopeQuery, type Input, type Operation, type Output } from "./contract";

export class MarketError extends Error {
  constructor(readonly code: string) { super(code); }
}

export async function fetchMarket<K extends Operation>(
  productId: string, operation: K, request: Input<K>, signal: AbortSignal,
): Promise<Output<K>> {
  const { method, response: schema } = operations[operation];
  const get = method === "GET";
  const base = "/api/products/" + productId + "/market-intelligence/" + operation;
  const response = await fetch(base + (get ? "?" + scopeQuery(request) : ""), {
    method, cache: "no-store", signal,
    ...(!get && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }),
  });
  const data = await response.json();
  if (!response.ok) throw new MarketError(typeof data?.error?.code === "string" ? data.error.code : "SERVICE_UNAVAILABLE");
  const result = schema.safeParse(data);
  if (!result.success || !matchesScope(result.data, productId, request)) throw new MarketError("SERVICE_UNAVAILABLE");
  return result.data as Output<K>;
}
