import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import type { ProductDetail } from "./product-contract";
import { ProductStatus } from "./product-list";
import { ProductGallery } from "./product-media";

const measurementUnits = { cm: "centimeter", in: "inch", g: "gram", kg: "kilogram" } as const;

export function formatProductDecimal(value: string, locale: string, options: Intl.NumberFormatOptions) {
  const [integral, fraction] = value.split(".");
  const format = new Intl.NumberFormat(locale, { ...options, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fractional = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false }).format(BigInt(fraction));
  return format.formatToParts(BigInt(integral))
    .map((part) => part.type === "fraction" ? fractional : part.value).join("");
}

export function ProductReturnLink({ href }: { href: string }) {
  const t = useTranslations("Products");
  return <Link prefetch={false} href={href} className={buttonVariants({ variant: "ghost", className: "min-h-11 w-fit max-w-full whitespace-normal" })}>
    <ArrowLeft aria-hidden="true" />{t("back")}
  </Link>;
}

function DetailsPanel({ title, fields, children }: {
  title: string; fields: { label: string; value: ReactNode }[]; children?: ReactNode;
}) {
  const t = useTranslations("Products");
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 shadow-panel sm:p-5">
      <h2 className="border-b pb-3 text-base font-semibold">{title}</h2>
      {children}
      <dl className="divide-y">
        {fields.map(({ label, value }) => (
          <div key={label} className="grid gap-x-4 gap-y-1 py-3 last:pb-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-sm font-medium wrap-anywhere">{value ?? <span className="font-normal text-muted-foreground">{t("notRecorded")}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ProductDetails({ product, backHref }: { product: ProductDetail; backHref: string }) {
  const t = useTranslations("Products");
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
      <div className="space-y-3">
        <ProductReturnLink href={backHref} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <WorkspacePageHeading title={product.name} description={t(`categories.${product.category}`)} />
          <ProductStatus status={product.status} />
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <ProductGallery key={product.id} productId={product.id}
          images={product.images.map(({ id, alt_text }) => ({ id, alt_text }))} labels={{
          gallery: t("gallery"), unavailable: t("imageUnavailable"),
          photos: product.images.map((image) => t("photo", { name: product.name, number: image.position + 1 })),
          choices: product.images.map((image) => t("showPhoto", { number: image.position + 1 })),
          positions: product.images.map((image) => t("photoPosition", { number: image.position + 1, total: product.images.length })),
        }} />
        <DetailsPanel title={t("craftDetails")} fields={[
          { label: t("craftType"), value: t(`crafts.${product.craft_type}`) },
          { label: t("technique"), value: product.production_technique ? t(`techniques.${product.production_technique}`) : null },
          { label: t("materialsLabel"), value: product.materials.length ? lists.format(product.materials.map((code) => t(`materials.${code}`))) : null },
          { label: t("coloursLabel"), value: product.colours.length ? lists.format(product.colours.map((code) => t(`colours.${code}`))) : null },
        ]}>
          {product.description && <p className="mt-4 border-b pb-4 text-sm/relaxed whitespace-pre-wrap wrap-anywhere">{product.description}</p>}
        </DetailsPanel>
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
        <DetailsPanel title={t("measurements")} fields={[
          { label: t("length"), value: measurement(product.length, product.dimension_unit) },
          { label: t("width"), value: measurement(product.width, product.dimension_unit) },
          { label: t("height"), value: measurement(product.height, product.dimension_unit) },
          { label: t("weight"), value: measurement(product.weight, product.weight_unit) },
        ]} />
        <DetailsPanel title={t("commercial")} fields={[
          { label: t("sellingPrice"), value: money(product.selling_price) },
          { label: t("productionCost"), value: money(product.production_cost) },
          { label: t("minimumOrder"), value: product.minimum_order_quantity === null ? null : integer.format(product.minimum_order_quantity) },
        ]} />
        <DetailsPanel title={t("production")} fields={[
          { label: t("availabilityLabel"), value: product.availability ? t(`availability.${product.availability}`) : null },
          { label: t("leadTime"), value: product.lead_time_days === null ? null : t("days", { count: product.lead_time_days }) },
          { label: t("created"), value: date.format(new Date(product.created_at)) },
          { label: t("updated"), value: date.format(new Date(product.updated_at)) },
        ]} />
      </div>
    </>
  );
}
