import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { journeySteps } from "@/features/landing/landing-content";

export async function HowItWorksSection() {
  const t = await getTranslations("Landing");
  return (
    <section id="how-it-works" aria-labelledby="journey-heading" className="scroll-mt-20 py-16 md:py-20 lg:py-24">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(16rem,0.65fr)_minmax(0,1.35fr)] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">{t("journey.eyebrow")}</p>
            <h2 id="journey-heading" className="text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">{t("journey.title")}</h2>
            <p className="mt-4 text-base/relaxed text-muted-foreground">{t("journey.description")}</p>
          </div>
          <ol className="relative space-y-0">
            {journeySteps.map((id, index) => (
              <li key={id} className="relative grid grid-cols-[3.25rem_1fr] gap-4 pb-9 last:pb-0 sm:grid-cols-[4rem_1fr] sm:gap-6">
                {index < journeySteps.length - 1 && <span aria-hidden="true" className="absolute top-12 bottom-0 left-[1.6rem] w-px bg-border sm:left-[1.95rem]" />}
                <span className="relative z-10 grid size-13 place-items-center rounded-full border-4 border-background bg-primary text-sm font-semibold text-primary-foreground sm:size-16">{String(index + 1).padStart(2, "0")}</span>
                <div className="pt-2 sm:pt-3">
                  <h3 className="text-lg font-semibold">{t(`items.${id}.title`)}</h3>
                  <p className="mt-2 max-w-xl text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t(`items.${id}.description`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
