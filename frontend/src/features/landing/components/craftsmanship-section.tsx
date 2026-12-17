import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import Link from "next/link";
import craft from "../../../../public/images/brand/artisan-craftsmanship.webp";
import entrepreneur from "../../../../public/images/brand/artisan-entrepreneur.webp";

export async function CraftsmanshipSection() {
  const t = await getTranslations("Landing");

  return (
    <section id="discover-artisans" aria-labelledby="craftsmanship-heading" className="heritage-story heritage-rule border-b py-14 sm:py-20 lg:py-24">
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <EditorialSplit media={
          <div className="motion-reveal">
            <div className="heritage-discovery-photos grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-3 sm:gap-5">
              <div className="border-t border-accent pt-2 sm:pt-3">
                <EditorialPhoto image={craft} alt={t("craftsmanship.processAlt")} position="56% 54%"
                  sizes="(min-width: 1440px) 315px, (min-width: 768px) 23vw, 38vw" />
              </div>
              <EditorialPhoto image={entrepreneur} alt={t("craftsmanship.entrepreneurAlt")} position="55% 50%"
                sizes="(min-width: 1440px) 350px, (min-width: 768px) 25vw, 38vw" />
            </div>
            <p className="mt-2 text-xs/relaxed text-muted-foreground">{t("craftsmanship.illustration")}</p>
          </div>
        }>
          <p className="text-sm font-semibold text-primary">{t("craftsmanship.eyebrow")}</p>
          <h2 id="craftsmanship-heading" className="type-page">{t("craftsmanship.title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("craftsmanship.description")}</p>
          <p className="border-s-2 border-accent ps-4 text-base/relaxed">{t("craftsmanship.agency")}</p>
          <Link href="/artisans" className="heritage-gold motion-control inline-flex min-h-12 w-fit items-center px-5 py-2 text-sm font-semibold">
            {t("hero.learn")}
          </Link>
        </EditorialSplit>
      </Container>
    </section>
  );
}
