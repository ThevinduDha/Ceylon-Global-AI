import { portfolioSchema, type Portfolio } from "./portfolio-contract";

export type PublicationOperation = "publish" | "unpublish" | "discovery";

export async function requestPortfolio(method: "GET" | "POST" | "PUT", body?: object, operation?: PublicationOperation):
  Promise<{ draft: Portfolio } | { error: string }> {
  try {
    const response = await fetch("/api/portfolio" + (operation ? "/" + operation : ""), {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000),
      ...(body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}),
    });
    const data = await response.json();
    if (response.ok) {
      const parsed = portfolioSchema.safeParse(data);
      if (parsed.success) return { draft: parsed.data };
    } else if (response.status < 500 && typeof data?.error?.code === "string") {
      return { error: data.error.code };
    }
  } catch {
    // After a lost response, reconcile with an authoritative read.
  }
  return { error: "SERVICE_UNAVAILABLE" };
}
