import { proxyConsultationHistory } from "@/features/export-consultant/server/proxy";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return proxyConsultationHistory(request);
}
