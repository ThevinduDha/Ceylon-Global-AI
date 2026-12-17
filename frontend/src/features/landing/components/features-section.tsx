import { ArrowRight, ClipboardCheck, Earth, ScanLine, Sparkles } from "lucide-react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import dashboard from "../../../../public/images/landing/atelier-preview.webp";
import productShowcase from "../../../../public/images/brand/royal-product-showcase.webp";

const capabilities = [
  { id: "product", Icon: ScanLine, tone: undefined },
  { id: "market", Icon: Earth, tone: "cyan" },
  { id: "consultant", Icon: Sparkles, tone: "violet" },
  { id: "export", Icon: ClipboardCheck, tone: "emerald" },
] as const;

export async function FeaturesSection() {
  const t = await getTranslations("Landing");

  return (
    <section id="features" tabIndex={-1} aria-labelledby="features-heading" className="scroll-mt-4 py-14 sm:py-20 lg:py-24">
      <Container className="@container/premium-features max-w-[90rem] space-y-10 px-5 lg:space-y-14 lg:px-12 xl:px-16">
        <div className="max-w-2xl space-y-3">
          <h2 id="features-heading" className="type-page">{t("features.title")}</h2>
          <p className="max-w-prose text-base/relaxed text-muted-foreground">{t("features.description")}</p>
        </div>
        <figure className="atelier-landing-preview">
          <Image src={dashboard} alt={t("features.previewAlt")} sizes="(min-width: 1440px) 1152px, 90vw" className="h-auto w-full" />
          <figcaption className="mt-3 text-xs/relaxed">{t("features.preview")}</figcaption>
        </figure>
        <ul className="grid gap-4 md:grid-cols-2">
          {capabilities.map(({ id, Icon, tone }) => (
            <li key={id} id={id === "product" ? "ai-studio" : undefined} tabIndex={id === "product" ? -1 : undefined} className="heritage-capability">
              <span className="gradient-icon" data-tone={tone} aria-hidden="true"><Icon size={21} /></span>
              <div className="min-w-0 space-y-2">
                <h3 className="type-section wrap-anywhere">{t(`features.${id}.title`)}</h3>
                <p className="text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t(`features.${id}.description`)}</p>
                {id === "export" && (
                  <a href="#global-markets" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
                    {t("features.export.link")} <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="landing-pricing grid gap-3 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] md:gap-8">
          <h3 className="type-section">{t("features.pricing.title")}</h3>
          <div className="max-w-prose space-y-2 text-muted-foreground">
            <p>{t("features.pricing.description")}</p>
            <p className="text-sm/relaxed">{t("features.pricing.boundary")}</p>
          </div>
        </div>
        <EditorialSplit mediaSide="start" media={
          <EditorialPhoto image={productShowcase} alt={t("features.portfolio.alt")} position="48% 50%"
            sizes="(min-width: 1440px) 755px, (min-width: 768px) 56vw, calc(100vw - 40px)" caption={t("illustration")} />
        }>
          <h3 className="type-section">{t("features.portfolio.title")}</h3>
          <p className="text-base/relaxed text-muted-foreground">{t("features.portfolio.description")}</p>
        </EditorialSplit>
      </Container>
    </section>
  );
}
