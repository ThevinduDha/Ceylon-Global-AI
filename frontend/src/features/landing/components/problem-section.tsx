import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { challenges } from "@/features/landing/landing-content";

export async function ProblemSection() {
  const t = await getTranslations("Landing");
  return (
    <section aria-labelledby="challenges-heading" className="@container py-16 md:py-20 lg:py-24">
      <Container>
        <div className="grid gap-10 @5xl:grid-cols-[minmax(15rem,0.7fr)_minmax(0,1.3fr)] @5xl:gap-16">
          <div>
            <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">{t("problem.eyebrow")}</p>
            <SectionHeading id="challenges-heading" title={t("problem.title")} description={t("problem.description")} />
          </div>
          <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border @min-[40rem]:grid-cols-2">
            {challenges.map(({ id, icon: Icon }, index) => (
              <li key={id} className={`bg-card p-6 ${index === challenges.length - 1 ? "sm:col-span-2" : ""}`}>
                <Icon aria-hidden="true" className="mb-5 size-6 text-primary" strokeWidth={1.75} />
                <h3 className="font-semibold">{t(`items.${id}.title`)}</h3>
                <p className="mt-2 text-sm/relaxed text-muted-foreground">{t(`items.${id}.description`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
