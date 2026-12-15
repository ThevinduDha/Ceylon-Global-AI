import { proxyConsultationHistory } from "@/features/export-consultant/server/proxy";

export const dynamic = "force-dynamic";

async function handle(request: Request, context: RouteContext<"/api/export-consultant/history/[consultationId]">) {
  const { consultationId } = await context.params;
  return proxyConsultationHistory(request, consultationId);
}

export { handle as GET, handle as DELETE };
