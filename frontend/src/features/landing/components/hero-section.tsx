import { getTranslations } from "next-intl/server";
import { ArrowDown, CheckCircle2 } from "lucide-react";
import Image from "next/image";
import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button";
import { PlatformAccessDialog } from "./platform-access-dialog";

export async function HeroSection() {
  const t = await getTranslations("Landing");
  return (
    <section id="home" aria-labelledby="hero-heading" tabIndex={-1} className="@container/hero scroll-mt-4 overflow-hidden border-b bg-card">
      <Container className="grid min-h-[calc(100svh-4.5rem)] items-center gap-10 py-14 @5xl/hero:grid-cols-[minmax(0,1fr)_minmax(25rem,0.9fr)] @5xl/hero:gap-16 @5xl/hero:py-20">
        <div className="max-w-3xl">
          <p className="mb-5 flex items-center gap-3 text-xs font-semibold tracking-[0.18em] text-primary uppercase sm:text-sm">
            <span className="h-px w-8 bg-accent" aria-hidden="true" /> {t("hero.eyebrow")}
          </p>
          <h1 id="hero-heading" className="text-4xl/tight font-semibold tracking-tight text-foreground sm:text-5xl/tight @5xl/hero:text-6xl/tight">
            {t.rich("hero.title", { highlight: (content) => <span className="text-primary">{content}</span> })}
          </h1>
          <p className="mt-6 max-w-2xl text-base/relaxed text-muted-foreground sm:text-lg/relaxed">
            {t("hero.description")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <PlatformAccessDialog action="register" label={t("hero.explore")} showArrow className="w-full sm:w-auto" />
            <a href="#about" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>
              {t("hero.learn")} <ArrowDown aria-hidden="true" />
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground" aria-label={t("hero.principles")}>
            {[t("hero.local"), t("hero.human"), t("hero.responsible")].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" className="size-4 text-primary" />{item}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mx-auto w-full max-w-xl @5xl/hero:max-w-none">
          <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-secondary/60 blur-2xl" aria-hidden="true" />
          <div className="overflow-hidden rounded-2xl border bg-background p-3 shadow-panel sm:p-5">
            <Image src="/images/landing/craft-to-market.svg" alt={t("hero.image")} width={800} height={680} priority className="h-auto w-full" />
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">{t("hero.caption")}</p>
        </div>
      </Container>
    </section>
  );
}
