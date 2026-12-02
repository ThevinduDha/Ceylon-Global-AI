import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

export function PageShell({ children, className, ...props }: ComponentProps<"main">) {
  return (
    <main className={cn("py-8 md:py-12 lg:py-16", className)} {...props}>
      <Container className="space-y-12 md:space-y-16">{children}</Container>
    </main>
  );
}
