import { getTranslations } from "next-intl/server";
import { ArrowRight, Layers3 } from "lucide-react";
import { Container } from "@/components/layout/container";
import { solutionPillars } from "@/features/landing/landing-content";

export async function SolutionSection() {
  const t = await getTranslations("Landing");
  return (
    <section id="about" aria-labelledby="solution-heading" tabIndex={-1} className="@container scroll-mt-4 bg-brand-band py-16 text-brand-band-foreground md:py-20 lg:py-24 [--muted-foreground:rgb(255_255_255_/_0.72)] [--ring:var(--accent)]">
      <Container>
        <div className="grid gap-12 @5xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.8fr)] @5xl:items-center @5xl:gap-20">
          <div>
            <p className="mb-4 text-xs font-semibold tracking-[0.16em] text-accent uppercase">{t("solution.eyebrow")}</p>
            <h2 id="solution-heading" className="max-w-2xl text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">{t("solution.title")}</h2>
            <p className="mt-5 max-w-2xl text-base/relaxed text-muted-foreground md:text-lg/relaxed">
              {t("solution.description")}
            </p>
            <p className="mt-6 flex items-start gap-3 border-l-2 border-accent pl-4 text-sm/relaxed text-brand-band-foreground/90">
              <Layers3 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
              {t("solution.limit")}
            </p>
          </div>
          <div className="space-y-4">
            {solutionPillars.map(({ id, icon: Icon }, index) => (
              <div key={id} className="grid grid-cols-[auto_1fr] gap-4 rounded-xl border border-white/15 bg-white/5 p-5 sm:p-6">
                <div className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon aria-hidden="true" className="size-5" /></div>
                <div>
                  <p className="mb-1 text-xs font-medium tracking-wider text-brand-band-foreground uppercase">0{index + 1}</p>
                  <h3 className="font-semibold">{t(`items.${id}.title`)}</h3>
                  <p className="mt-1 text-sm/relaxed text-muted-foreground">{t(`items.${id}.description`)}</p>
                </div>
              </div>
            ))}
            <a href="#features" className="inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-semibold text-accent hover:underline hover:underline-offset-4">
              {t("solution.explore")} <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
