import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

export function PageShell({ children, className, containerClassName, ...props }: ComponentProps<"main"> & {
  containerClassName?: string;
}) {
  return (
    <main className={cn("py-8 md:py-12 lg:py-16", className)} {...props}>
      <Container className={cn("space-y-12 md:space-y-16", containerClassName)}>{children}</Container>
    </main>
  );
}
