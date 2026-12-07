import { ArrowDown } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { PhotoSlideshow } from "@/components/shared/photo-slideshow";
import { buttonVariants } from "@/components/ui/button";
import { getBrandIllustrations } from "@/lib/brand-illustrations";
import { PlatformAccessDialog } from "./platform-access-dialog";

export async function HeroSection() {
  const [t, visuals, { Slideshow }, slides] = await Promise.all([
    getTranslations("Landing.hero"),
    getTranslations("Visuals"),
    getMessages(),
    getBrandIllustrations("hero"),
  ]);

  return (
    <section id="home" aria-labelledby="hero-heading" tabIndex={-1} className="landing-first-paint @container/hero scroll-mt-4 border-b bg-background">
      <Container className="grid max-w-[90rem] items-center gap-8 py-8 sm:gap-10 sm:py-11 @5xl/hero:grid-cols-[minmax(0,0.44fr)_minmax(0,0.56fr)] @5xl/hero:py-14 @7xl/hero:gap-14 @7xl/hero:py-18">
        <div className="min-w-0">
          <p className="flex items-center gap-3 text-xs/relaxed font-semibold tracking-[0.12em] text-primary uppercase">
            <span className="h-0.5 w-7 shrink-0 bg-accent" aria-hidden="true" />
            {t("eyebrow")}
          </p>
          <h1 id="hero-heading" className="mt-4 text-4xl/[1.08] font-semibold tracking-tighter sm:text-5xl/[1.08] @7xl/hero:text-[clamp(3rem,5vw,4.75rem)]/[1.02]">
            {t.rich("title", { highlight: (content) => <span className="block text-primary">{content}</span> })}
          </h1>
          <p className="mt-4 max-w-[42ch] text-base/relaxed text-muted-foreground sm:mt-5 sm:text-lg/relaxed">
            {t("description")}
          </p>
          <div className="mt-6 flex flex-wrap items-start gap-2 sm:gap-3">
            <PlatformAccessDialog action="register" label={t("explore")} showArrow className="min-h-12 max-w-full gap-2 px-4 font-semibold" />
            <a href="#features" className={buttonVariants({ variant: "ghost", size: "lg", className: "max-w-full px-3 whitespace-normal py-2 text-center hover:underline hover:underline-offset-4" })}>
              {t("learn")} <ArrowDown aria-hidden="true" />
            </a>
          </div>
        </div>
        <figure className="min-w-0" aria-label={visuals("showcase")}>
          <NextIntlClientProvider messages={{ Slideshow }}>
            <PhotoSlideshow
              slides={slides}
              label={visuals("showcase")}
              presentation="hero"
              autoplay
              autoplayIntervalMs={4000}
              prioritizeFirstImage
              sizes="(min-width: 1440px) 740px, (min-width: 1024px) calc(56vw - 60px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
            />
          </NextIntlClientProvider>
          <figcaption className="mt-1 text-xs/relaxed text-muted-foreground">{visuals("credits")}</figcaption>
        </figure>
      </Container>
    </section>
  );
}
