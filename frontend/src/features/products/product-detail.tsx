import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import type { ProductDetail } from "./product-contract";
import { productJourney } from "@/features/workspace/product-journey";
import { ProductStatus } from "./product-list";
import { ProductGallery } from "./product-media";

const measurementUnits = { cm: "centimeter", in: "inch", g: "gram", kg: "kilogram", ml: "milliliter", l: "liter" } as const;

export function formatProductDecimal(value: string, locale: string, options: Intl.NumberFormatOptions) {
  const [integral, fraction] = value.split(".");
  const format = new Intl.NumberFormat(locale, { ...options, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fractional = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false }).format(BigInt(fraction));
  return format.formatToParts(BigInt(integral))
    .map((part) => part.type === "fraction" ? fractional : part.value).join("");
}

export function ProductReturnLink({ href, label }: { href: string; label?: string }) {
  const t = useTranslations("Products");
  return <Link prefetch={false} href={href} className="inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-sm text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
    <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />{label ?? t("back")}
  </Link>;
}

function DetailsPanel({ title, fields }: {
  title: string; fields: { label: string; value: ReactNode }[];
}) {
  const t = useTranslations("Products");
  return (
    <section className="workspace-panel p-4">
      <h2 className="mb-3.5 text-lg font-medium">{title}</h2>
      <dl className="divide-y">
        {fields.map(({ label, value }) => (
          <div key={label} className="grid gap-x-3 gap-y-0.5 py-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,7.5rem),1fr))]">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-sm font-medium wrap-anywhere">{value ?? <span className="font-normal text-muted-foreground">{t("notRecorded")}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ProductDetails({ product, backHref, actions, destination }: { product: ProductDetail; backHref: string; actions?: ReactNode; destination?: unknown }) {
  const t = useTranslations("Products");
  const editor = useTranslations("ProductEditor");
  const locale = useLocale();
  const lists = new Intl.ListFormat(locale, { style: "long" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Colombo" });
  const integer = new Intl.NumberFormat(locale);
  const money = (value: string | null) => value !== null && product.currency
    ? formatProductDecimal(value, locale, { style: "currency", currency: product.currency, currencyDisplay: "code" })
    : null;
  const measurement = (value: string | null, unit: keyof typeof measurementUnits | null) => value !== null && unit
    ? formatProductDecimal(value, locale, { style: "unit", unit: measurementUnits[unit], unitDisplay: "short" })
    : null;

  return (
    <>
      <div className="space-y-4">
        <ProductReturnLink href={backHref} />
        <div className="@container">
        <div className="grid min-w-0 items-start gap-6 @2xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] @2xl:grid-rows-[auto_1fr] @2xl:gap-8">
          <header className="min-w-0 space-y-4 @2xl:col-start-2 @2xl:row-start-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span>{t(`categories.${product.category}`)}</span><span aria-hidden="true">/</span>
              <span>{t(`crafts.${product.craft_type}`)}</span>
            </div>
            <h1 className="workspace-title atelier-display" dir="auto">{product.name}</h1>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <ProductStatus status={product.status} />
              {product.selling_price !== null && <p className="border-s ps-4 text-lg font-medium tabular-nums">
                <span className="sr-only">{t("sellingPrice")} </span>{money(product.selling_price)}
              </p>}
            </div>
            {product.description && <p className="max-w-prose text-sm/relaxed whitespace-pre-wrap text-muted-foreground sm:text-base/relaxed">{product.description}</p>}
            {actions}
          </header>
          <div className="min-w-0 @2xl:col-start-1 @2xl:row-span-2 @2xl:row-start-1">
          <ProductGallery key={product.id} productId={product.id}
          images={product.images.map(({ id, alt_text }) => ({ id, alt_text }))} labels={{
          gallery: t("gallery"), unavailable: t("imageUnavailable"),
          photos: product.images.map((image) => t("photo", { name: product.name, number: image.position + 1 })),
          choices: product.images.map((image) => t("showPhoto", { number: image.position + 1 })),
          positions: product.images.map((image) => t("photoPosition", { number: image.position + 1, total: product.images.length })),
        }} footer={actions && product.status !== "archived" && <Link href={productJourney(product.id, destination).editor + "#product-images"}
          className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>{editor("manageImages")}</Link>} />
          </div>
          <div className="min-w-0 @2xl:col-start-2 @2xl:row-start-2">
          <DetailsPanel title={t("craftDetails")} fields={[
          { label: t("craftType"), value: t(`crafts.${product.craft_type}`) },
          { label: t("technique"), value: product.production_technique ? t(`techniques.${product.production_technique}`) : null },
          { label: t("materialsLabel"), value: product.materials.length ? lists.format(product.materials.map((code) => t(`materials.${code}`))) : null },
          { label: t("coloursLabel"), value: product.colours.length ? lists.format(product.colours.map((code) => t(`colours.${code}`))) : null },
          ]} />
          </div>
        </div>
        </div>
      </div>
      <div className="grid gap-x-7 gap-y-6 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        <DetailsPanel title={t("measurements")} fields={[
          { label: t("length"), value: measurement(product.length, product.dimension_unit) },
          { label: t("width"), value: measurement(product.width, product.dimension_unit) },
          { label: t("height"), value: measurement(product.height, product.dimension_unit) },
          { label: t("weight"), value: measurement(product.weight, product.weight_unit) },
          ...(product.volume ? [{ label: editor("volume"), value: measurement(product.volume, product.volume_unit ?? null) }] : []),
        ]} />
        <DetailsPanel title={t("commercial")} fields={[
          { label: t("sellingPrice"), value: money(product.selling_price) },
          { label: t("productionCost"), value: money(product.production_cost) },
          ...(product.selling_unit ? [{ label: editor("sellingUnit"), value: editor("sellingUnits." + product.selling_unit) }] : []),
          { label: t("minimumOrder"), value: product.minimum_order_quantity === null ? null : integer.format(product.minimum_order_quantity) },
        ]} />
        <DetailsPanel title={t("production")} fields={[
          { label: t("availabilityLabel"), value: product.availability ? t(`availability.${product.availability}`) : null },
          { label: t("leadTime"), value: product.lead_time_days === null ? null : t("days", { count: product.lead_time_days }) },
        ]} />
        <DetailsPanel title={t("record")} fields={[
          { label: t("created"), value: date.format(new Date(product.created_at)) },
          { label: t("updated"), value: date.format(new Date(product.updated_at)) },
        ]} />
      </div>
    </>
  );
}
