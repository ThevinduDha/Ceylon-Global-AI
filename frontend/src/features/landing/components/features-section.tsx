import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { capabilities } from "@/features/landing/landing-content";

export async function FeaturesSection() {
  const t = await getTranslations("Landing");
  return (
    <section id="features" aria-labelledby="features-heading" tabIndex={-1} className="@container scroll-mt-4 bg-card py-16 md:py-20 lg:py-24">
      <Container>
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">{t("features.eyebrow")}</p>
          <h2 id="features-heading" className="text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">{t("features.title")}</h2>
          <p className="mt-4 text-base/relaxed text-muted-foreground">{t("features.description")}</p>
        </div>
        <ul className="mt-10 grid gap-4 @min-[48rem]:grid-cols-2 lg:mt-12 @5xl:grid-cols-3">
          {capabilities.map(({ id, icon: Icon, status }, index) => (
            <li key={id} className="group relative min-w-0 rounded-xl border bg-background p-6 transition-colors hover:border-primary/35">
              <div className="mb-8 flex items-start justify-between gap-4">
                <div className="grid size-12 place-items-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><Icon aria-hidden="true" className="size-6" strokeWidth={1.75} /></div>
                <span aria-hidden="true" className="font-mono text-xs text-muted-foreground">0{index + 1}</span>
              </div>
              <h3 className="text-lg font-semibold">{t(`items.${id}.title`)}</h3>
              <p className="mt-2 text-sm/relaxed text-muted-foreground">{t(`items.${id}.description`)}</p>
              <Badge variant="secondary" className="mt-5">{t(`status.${status}`)}</Badge>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
