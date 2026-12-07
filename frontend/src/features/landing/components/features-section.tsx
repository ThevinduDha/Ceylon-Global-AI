import { ArrowRight, FileCheck2, ImagePlus, MessagesSquare } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { CapabilityGrid, EditorialSection, EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto, ProductPreview } from "@/components/shared/visual-presentation";
import handloom from "../../../../public/images/brand/premium-handloom.webp";

export async function FeaturesSection() {
  const t = await getTranslations("Landing");
  const preview = t("features.preview");

  return (
    <Container className="max-w-[90rem]">
      <EditorialSection id="features" tabIndex={-1} eyebrow={t("features.eyebrow")}
        title={t("features.title")} description={t("features.description")}
        className="@container/features space-y-10 border-t py-12 wrap-anywhere sm:py-16 md:space-y-14 lg:py-24 [&_h2]:text-3xl/tight sm:[&_h2]:text-4xl/tight"
      >
        <EditorialSplit media={
          <ProductPreview label={preview}>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:gap-6">
              <div className="grid content-center gap-3 border border-accent/60 bg-secondary p-4 text-secondary-foreground sm:p-6">
                <ImagePlus aria-hidden="true" className="size-6" />
                <p className="font-semibold">{t("features.product.inputs")}</p>
                <p className="text-sm/relaxed">{t("features.product.inputDetail")}</p>
              </div>
              <dl className="divide-y border-y text-sm">
                {(["material", "category", "presentation"] as const).map((field) => (
                  <div key={field} className="py-3">
                    <dt className="font-semibold">{t(`features.product.${field}`)}</dt>
                    <dd className="mt-0.5 text-muted-foreground">{t(`features.product.${field}Detail`)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </ProductPreview>
        }>
          <h3 className="text-2xl/tight font-semibold tracking-tight sm:text-3xl/tight">{t("features.product.title")}</h3>
          <p className="text-base/relaxed text-muted-foreground">{t("features.product.description")}</p>
        </EditorialSplit>

        <div className="grid gap-6 border-y bg-card px-4 py-6 sm:px-6 @min-[44rem]/features:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] @min-[44rem]/features:gap-8 @min-[44rem]/features:p-8 lg:gap-12">
          <div className="space-y-3">
            <h3 className="text-2xl/tight font-semibold tracking-tight">{t("features.market.title")}</h3>
            <p className="max-w-prose text-muted-foreground">{t("features.market.description")}</p>
            <p className="border-s-2 border-accent ps-3 text-sm/relaxed font-medium">{t("features.market.criteria")}</p>
          </div>
          <div className="space-y-3 border-t pt-6 @min-[44rem]/features:border-s @min-[44rem]/features:border-t-0 @min-[44rem]/features:ps-8 @min-[44rem]/features:pt-0">
            <h3 className="text-2xl/tight font-semibold tracking-tight">{t("features.pricing.title")}</h3>
            <p className="max-w-prose text-muted-foreground">{t("features.pricing.description")}</p>
            <p className="text-sm/relaxed font-medium">{t("features.pricing.boundary")}</p>
          </div>
        </div>

        <EditorialSplit mediaSide="start" media={
          <ProductPreview label={preview}>
            <EditorialPhoto image={handloom} alt={t("features.portfolio.alt")} position="50% 56%"
              sizes="(min-width: 1440px) 755px, (min-width: 768px) 56vw, (min-width: 640px) calc(100vw - 100px), calc(100vw - 66px)"
              caption={t("illustration")} />
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-3">
              <p className="font-semibold">{t("features.portfolio.sample")}</p>
              <p className="text-sm text-muted-foreground">{t("features.portfolio.sampleDetail")}</p>
            </div>
          </ProductPreview>
        }>
          <h3 className="text-2xl/tight font-semibold tracking-tight sm:text-3xl/tight">{t("features.portfolio.title")}</h3>
          <p className="text-base/relaxed text-muted-foreground">{t("features.portfolio.description")}</p>
        </EditorialSplit>

        <CapabilityGrid className="sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <li className="space-y-3 bg-background py-6 sm:pe-5 lg:pe-8">
            <MessagesSquare aria-hidden="true" className="size-6 text-primary" />
            <h3 className="text-2xl/tight font-semibold tracking-tight">{t("features.consultant.title")}</h3>
            <p className="max-w-prose text-muted-foreground">{t("features.consultant.description")}</p>
            <p className="max-w-prose border-s-2 border-accent ps-3 text-sm/relaxed">{t("features.consultant.prompt")}</p>
          </li>
          <li className="space-y-3 bg-background py-6 sm:ps-5 lg:ps-8">
            <FileCheck2 aria-hidden="true" className="size-6 text-primary" />
            <h3 className="text-2xl/tight font-semibold tracking-tight">{t("features.export.title")}</h3>
            <p className="max-w-prose text-muted-foreground">{t("features.export.description")}</p>
            <a href="#global-markets" className="motion-control inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold text-primary underline-offset-4 hover:underline">
              {t("features.export.link")} <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
          </li>
        </CapabilityGrid>
      </EditorialSection>
    </Container>
  );
}
