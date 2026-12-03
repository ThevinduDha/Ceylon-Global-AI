import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { capabilities } from "@/features/landing/landing-content";

export function FeaturesSection() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-20 bg-card py-16 md:py-20 lg:py-24">
      <Container>
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">Platform roadmap</p>
          <h2 id="features-heading" className="text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">Capabilities designed around the artisan journey</h2>
          <p className="mt-4 text-base/relaxed text-muted-foreground">These areas describe the direction of the platform. Advanced intelligence, pricing, and consultant features are planned and are not yet operational.</p>
        </div>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:mt-12 lg:grid-cols-3">
          {capabilities.map(({ title, description, icon: Icon, status }, index) => (
            <li key={title} className="group relative min-w-0 rounded-xl border bg-background p-6 transition-colors hover:border-primary/35">
              <div className="mb-8 flex items-start justify-between gap-4">
                <div className="grid size-12 place-items-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Icon aria-hidden="true" className="size-6" strokeWidth={1.75} /></div>
                <span aria-hidden="true" className="font-mono text-xs text-muted-foreground/70">0{index + 1}</span>
              </div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm/relaxed text-muted-foreground">{description}</p>
              <Badge variant="secondary" className="mt-5">{status}</Badge>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
