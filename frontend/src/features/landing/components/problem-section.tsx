import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { challenges } from "@/features/landing/landing-content";

export function ProblemSection() {
  return (
    <section aria-labelledby="challenges-heading" className="py-16 md:py-20 lg:py-24">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(15rem,0.7fr)_minmax(0,1.3fr)] lg:gap-16">
          <div>
            <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">The challenge</p>
            <SectionHeading id="challenges-heading" title="Exceptional craft deserves clearer pathways" description="Quality and originality alone do not make international markets easy to navigate. Small producers often have to piece together critical information from many places." />
          </div>
          <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2">
            {challenges.map(({ title, description, icon: Icon }, index) => (
              <li key={title} className={`bg-card p-6 ${index === challenges.length - 1 ? "sm:col-span-2" : ""}`}>
                <Icon aria-hidden="true" className="mb-5 size-6 text-primary" strokeWidth={1.75} />
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm/relaxed text-muted-foreground">{description}</p>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
