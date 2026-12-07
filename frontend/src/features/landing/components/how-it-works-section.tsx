import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";

const steps = ["profile", "describe", "insights", "improve", "prepare"] as const;

export async function HowItWorksSection() {
  const t = await getTranslations("Landing.journey");

  return (
    <section id="how-it-works" aria-labelledby="journey-heading" tabIndex={-1} className="@container scroll-mt-4 border-y bg-card py-12 sm:py-16 lg:py-24">
      <Container className="grid max-w-[90rem] items-start gap-8 @5xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] @5xl:gap-16">
        <div className="max-w-lg space-y-4">
          <p className="text-sm font-semibold text-primary">{t("eyebrow")}</p>
          <h2 id="journey-heading" className="text-3xl/tight font-semibold tracking-tight sm:text-4xl/tight">{t("title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("description")}</p>
          <p className="border-s-2 border-accent ps-4 text-sm/relaxed">{t("availability")}</p>
        </div>
        <ol role="list" className="divide-y border-y">
          {steps.map((id, index) => (
            <li key={id} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 py-4 sm:gap-5 sm:py-5">
              <span aria-hidden="true" className="font-mono text-sm font-semibold text-primary">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-lg font-semibold">{t(`steps.${id}.title`)}</h3>
                <p className="mt-1 max-w-prose text-sm/relaxed text-muted-foreground">{t(`steps.${id}.description`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
