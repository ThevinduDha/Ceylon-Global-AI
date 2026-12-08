import { portfolioHandler } from "@/features/portfolio/server/portfolio-api";

function handle(request: Request) {
  return portfolioHandler(request);
}

export { handle as GET, handle as POST, handle as PUT };
