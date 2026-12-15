import { portfolioHandler } from "@/features/portfolio/server/portfolio-api";

export function POST(request: Request) {
  return portfolioHandler(request, "description");
}
