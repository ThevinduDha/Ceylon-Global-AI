import { z } from "zod";
import { accountSession } from "@/features/auth/server/account";
import { readProductJson } from "@/features/products/server/product-mutate";
import { marketplaceApi } from "@/features/marketplace/server";
import { appOrigin } from "@/lib/staging/runtime";

async function mutate(request: Request) {
  const fail = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("origin") !== appOrigin(request)) return fail(403);
  const session = await accountSession();
  if (session.status !== 200) return fail(session.status);
  const action = new URL(request.url).searchParams.get("action");
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  const path = action === "buy" && request.method === "POST" ? "/me/buyer/marketplace/orders" :
    action === "simulate" && request.method === "POST" && id.success ? "/me/buyer/marketplace/orders/" + id.data + "/simulation" :
    action === "offer" && request.method === "PUT" && id.success ? "/me/artisan/marketplace/offers/" + id.data :
    action === "fulfil" && request.method === "PATCH" && id.success ? "/me/artisan/marketplace/orders/" + id.data : null;
  if (!path) return fail(404);
  try {
    const body = await readProductJson(request, 8192);
    const response = await marketplaceApi(path, session.token, request.method, JSON.stringify(body));
    return new Response(await response.text(), { status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
  } catch { return fail(503); }
}
export const POST = mutate;
export const PUT = mutate;
export const PATCH = mutate;
