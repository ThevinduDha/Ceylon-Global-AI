import { proxyConsultation } from "@/features/export-consultant/server/proxy";
import { privateProductHeaders } from "@/features/products/server/product-mutate";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return proxyConsultation(request);
}

function methodNotAllowed() {
  return Response.json({ error: { code: "METHOD_NOT_ALLOWED" } }, {
    status: 405, headers: { ...privateProductHeaders, Allow: "POST" },
  });
}

export { methodNotAllowed as GET, methodNotAllowed as HEAD, methodNotAllowed as PUT,
  methodNotAllowed as PATCH, methodNotAllowed as DELETE, methodNotAllowed as OPTIONS };
