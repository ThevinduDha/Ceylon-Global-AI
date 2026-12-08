import "server-only";

import { cache } from "react";
import { verifiedWebp } from "@/features/products/server/product-read";
import { publicPortfolioSchema, showcaseSlugSchema } from "../portfolio-contract";
import { z } from "zod";

export const showcaseHeaders = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

function readShowcase(path: string) {
  const origin = process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000";
  if (origin !== "http://127.0.0.1:8000" || process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1") {
    throw new Error("Local showcase API is unavailable.");
  }
  return fetch(origin + "/public/portfolios/" + path, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6_000),
  });
}

export const loadShowcase = cache(async (slug: string) => {
  if (!showcaseSlugSchema.safeParse(slug).success) return { kind: "missing" } as const;
  try {
    const response = await readShowcase(slug);
    if (response.status === 404) return { kind: "missing" } as const;
    if (response.ok) {
      const size = Number(response.headers.get("content-length"));
      if (Number.isInteger(size) && size > 0 && size <= 180 * 1024) {
        const result = publicPortfolioSchema.safeParse(await response.json());
        if (result.success && result.data.slug === slug) return { kind: "ready", data: result.data } as const;
      }
    }
  } catch {
    // Do not expose origin or provider details.
  }
  return { kind: "unavailable" } as const;
});

export async function showcaseImage(request: Request, slug: string, asset: string) {
  const missing = () => Response.json({ error: { code: "PUBLIC_NOT_FOUND" } }, { status: 404, headers: showcaseHeaders });
  if (new URL(request.url).search || !showcaseSlugSchema.safeParse(slug).success || !z.uuidv4().safeParse(asset).success) {
    return missing();
  }
  try {
    const response = await readShowcase(slug + "/images/" + asset);
    if (response.status === 404) return missing();
    if (response.ok) {
      const bytes = await verifiedWebp(response);
      if (bytes) return new Response(bytes, {
        headers: { ...showcaseHeaders, "Content-Type": "image/webp", "Content-Length": String(bytes.length) },
      });
    }
  } catch {
    // An unavailable object service does not disclose its key or origin.
  }
  return Response.json({ error: { code: "SERVICE_UNAVAILABLE" } }, { status: 503, headers: showcaseHeaders });
}
