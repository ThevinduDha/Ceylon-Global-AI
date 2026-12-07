import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ArrowRight, FileText, Images, Package } from "lucide-react";

import { CapabilityGrid, EditorialSection, EditorialSplit } from "@/components/layout/editorial-section";
import { PhotoSlideshow, type SlideshowPhoto } from "@/components/shared/photo-slideshow";
import { EditorialCallToAction, EditorialPhoto, ProductPreview } from "@/components/shared/visual-presentation";
import { buttonVariants } from "@/components/ui/button";
import batik from "../../../public/images/brand/luxury-batik.webp";
import craft from "../../../public/images/brand/artisan-craftsmanship.webp";
import handloom from "../../../public/images/brand/premium-handloom.webp";

const assets = [
  { id: "batik", image: batik, position: "78% 50%" },
  { id: "craft", image: craft, position: "60% 55%" },
  { id: "handloom", image: handloom, position: "52% 55%" },
] as const;

const capabilities = [
  { id: "details", Icon: Package },
  { id: "images", Icon: Images },
  { id: "notes", Icon: FileText },
] as const;

export async function VisualExamples() {
  const t = await getTranslations("Visuals");
  const { Slideshow } = await getMessages();
  const slides: SlideshowPhoto[] = assets.map((asset) => ({
    ...asset,
    alt: t(`photos.${asset.id}.alt`),
    title: t(`photos.${asset.id}.title`),
    description: t(`photos.${asset.id}.description`),
  }));
  const photo = slides[2];

  return (
    <EditorialSection id="visuals" title={t("title")} description={t("intro")}>
      <p className="text-xs/relaxed text-muted-foreground">{t("credits")}</p>
      <NextIntlClientProvider messages={{ Slideshow }}>
        <PhotoSlideshow
          slides={slides}
          label={t("showcase")}
          sizes="(min-width: 1280px) 1216px, (min-width: 1024px) calc(100vw - 64px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
        />
      </NextIntlClientProvider>

      <EditorialSplit
        mediaSide="start"
        media={<EditorialPhoto image={handloom} alt={photo.alt} position={photo.position}
          sizes="(min-width: 1280px) 701px, (min-width: 768px) 58vw, calc(100vw - 32px)"
          caption={t("imageCredit")}
        />}
      >
        <h3 className="text-2xl font-semibold tracking-tight">{t("splitTitle")}</h3>
        <p className="text-muted-foreground">{t("splitDescription")}</p>
      </EditorialSplit>

      <EditorialSplit media={<ProductPreview label={t("illustrative")}>
        <h4 className="text-lg font-semibold">{t("sample")}</h4>
        <dl className="mt-4 divide-y text-sm">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3"><dt className="text-muted-foreground">{t("material")}</dt><dd>{t("cotton")}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3"><dt className="text-muted-foreground">{t("technique")}</dt><dd>{t("batik")}</dd></div>
        </dl>
      </ProductPreview>}>
        <h3 className="text-2xl font-semibold tracking-tight">{t("previewTitle")}</h3>
        <p className="text-muted-foreground">{t("previewDescription")}</p>
      </EditorialSplit>

      <CapabilityGrid>
        {capabilities.map(({ id, Icon }) => (
          <li key={id} className="min-w-0 bg-card p-5 first:sm:col-span-2 first:lg:col-span-1 lg:p-7">
            <Icon aria-hidden="true" className="mb-4 size-5 text-primary" />
            <h3 className="font-semibold">{t(`capabilities.${id}.title`)}</h3>
            <p className="mt-2 text-sm/relaxed text-muted-foreground">{t(`capabilities.${id}.description`)}</p>
          </li>
        ))}
      </CapabilityGrid>

      <EditorialCallToAction title={t("ctaTitle")} description={t("ctaDescription")}
        action={<a href="#motion" className={buttonVariants({ className: "max-w-full whitespace-normal text-center" })}>
          {t("ctaAction")} <ArrowRight aria-hidden="true" />
        </a>}
      />
    </EditorialSection>
  );
}
