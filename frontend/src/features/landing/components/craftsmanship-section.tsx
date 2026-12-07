import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import craft from "../../../../public/images/brand/artisan-craftsmanship.webp";
import entrepreneur from "../../../../public/images/brand/artisan-entrepreneur.webp";

export async function CraftsmanshipSection() {
  const t = await getTranslations("Landing");

  return (
    <section aria-labelledby="craftsmanship-heading" className="border-b bg-card py-12 sm:py-16 lg:py-24">
      <Container className="max-w-[90rem]">
        <EditorialSplit mediaSide="start" media={
          <div className="motion-reveal">
            <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-start gap-2 sm:gap-4">
              <div className="mt-6 border-t border-accent pt-2 sm:mt-12 sm:pt-3">
                <EditorialPhoto image={craft} alt={t("craftsmanship.processAlt")} position="56% 54%"
                  sizes="(min-width: 1440px) 315px, (min-width: 768px) 23vw, 38vw" />
              </div>
              <EditorialPhoto image={entrepreneur} alt={t("craftsmanship.entrepreneurAlt")} position="55% 50%"
                sizes="(min-width: 1440px) 475px, (min-width: 768px) 34vw, 57vw" />
            </div>
            <p className="mt-2 text-xs/relaxed text-muted-foreground">{t("craftsmanship.illustration")}</p>
          </div>
        }>
          <p className="text-sm font-semibold text-primary">{t("craftsmanship.eyebrow")}</p>
          <h2 id="craftsmanship-heading" className="text-3xl/tight font-semibold tracking-tight sm:text-4xl/tight">{t("craftsmanship.title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("craftsmanship.description")}</p>
          <p className="border-s-2 border-accent ps-4 text-base/relaxed">{t("craftsmanship.agency")}</p>
        </EditorialSplit>
      </Container>
    </section>
  );
}
