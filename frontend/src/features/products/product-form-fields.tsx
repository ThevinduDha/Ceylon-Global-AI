"use client";

import { useTranslations } from "next-intl";
import { useFormContext } from "react-hook-form";
import type { ComponentProps, ReactNode } from "react";
import { categories, crafts } from "./product-contract";
import { availability, colours, currencies, dimensionUnits, materials, techniques, weightUnits, type ProductFormValues } from "./product-edit-contract";

type Field = keyof ProductFormValues;
type TextField = Exclude<Field, "materials" | "colours">;
export const productFieldClass = "atelier-field type-control w-full min-h-11 min-w-0 rounded-md border border-input bg-field px-3 py-2 text-sm motion-safe:transition-colors motion-safe:duration-150 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive";
const swatches: Record<(typeof colours)[number], string> = {
  black: "#202020", white: "#fff", grey: "#929391", brown: "#795641",
  red: "#b34342", orange: "#ce763c", yellow: "#e5ba47", green: "#508262",
  blue: "#48709d", purple: "#7d638f", pink: "#ce899e", beige: "#d9c8a9",
  multicolour: "conic-gradient(#bd6552, #dbc36b, #5e8a69, #6a7ca7, #bd6552)",
  other: "transparent",
};

export function ProductChoice({ label, colour, ...input }: ComponentProps<"input"> & {
  label: string; colour?: (typeof colours)[number];
}) {
  return <label className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm motion-safe:transition-colors motion-safe:duration-150 hover:border-input has-checked:border-primary has-checked:bg-secondary has-checked:text-secondary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
    <input {...input} type="checkbox" className="size-4 shrink-0 accent-primary focus-visible:outline-none" />
    {colour && <span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-input"
      style={{ background: swatches[colour] }} />}
    <span className="min-w-0 wrap-anywhere">{label}</span>
  </label>;
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return <fieldset id={id} tabIndex={-1} className="atelier-form-section relative min-w-0 scroll-mt-6 pt-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
    <legend className="max-w-full border-s-2 border-accent ps-2.5 pe-4 text-lg/relaxed font-semibold">{title}</legend>
    <p className="mb-3 max-w-prose text-sm/relaxed text-muted-foreground sm:mb-4">{description}</p>
    <div className="grid min-w-0 gap-x-5 gap-y-3 @lg:grid-cols-2">{children}</div>
  </fieldset>;
}

function FieldError({ name }: { name: Field }) {
  const t = useTranslations("ProductEditor");
  const { formState: { errors } } = useFormContext<ProductFormValues>();
  const message = errors[name]?.message;
  return message && <p id={"error-" + name} className="border-s-2 border-destructive ps-2 text-sm/relaxed font-medium text-destructive">{t.has("validation." + message) ? t("validation." + message) : t("errors.VALIDATION_ERROR")}</p>;
}

function Input({ name, label, required, options, inputMode, multiline, hint }: {
  name: TextField; label: string; required?: boolean; options?: { value: string; label: string }[];
  inputMode?: "decimal" | "numeric"; multiline?: boolean; hint?: string;
}) {
  const t = useTranslations("ProductEditor");
  const { register, formState: { errors } } = useFormContext<ProductFormValues>();
  const properties = {
    ...register(name), id: "product-" + name, className: productFieldClass,
    "aria-invalid": Boolean(errors[name]), "aria-required": required,
    "aria-describedby": [hint && "hint-" + name, errors[name] && "error-" + name].filter(Boolean).join(" ") || undefined,
  };
  const fullWidth = multiline || name === "name";
  return <div className={fullWidth ? "min-w-0 space-y-1.5 @lg:col-span-2" : "min-w-0 space-y-1.5"}>
    <label className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-medium" htmlFor={properties.id}>{label}
      {required ? <span aria-hidden="true" className="text-primary">*</span> :
        <span aria-hidden="true" className="text-xs font-normal text-muted-foreground">{t("optional")}</span>}
    </label>
    {options ? <select {...properties}>
      <option value="">{required ? t("choose") : t("notSpecified")}</option>
      {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
    </select> : multiline ? <textarea {...properties} rows={4} /> : <input {...properties} inputMode={inputMode} />}
    {hint && <p id={"hint-" + name} className="text-xs/relaxed text-muted-foreground">{hint}</p>}
    <FieldError name={name} />
  </div>;
}

function Choices({ name, label, options, limit }: {
  name: "materials" | "colours"; label: string; options: { value: string; label: string }[]; limit: number;
}) {
  const t = useTranslations("ProductEditor");
  const { register, formState: { errors } } = useFormContext<ProductFormValues>();
  return <fieldset className="min-w-0 space-y-2 @lg:col-span-2" aria-describedby={errors[name] ? "hint-" + name + " error-" + name : "hint-" + name}>
    <legend className="text-sm font-medium">{label}</legend>
    <p id={"hint-" + name} className="text-xs text-muted-foreground">{t("chooseLimit", { count: limit })}</p>
    <div className="flex flex-wrap gap-2">
      {options.map((item) => <ProductChoice key={item.value} value={item.value} {...register(name)} label={item.label}
        colour={name === "colours" ? item.value as (typeof colours)[number] : undefined} />)}
    </div>
    <FieldError name={name} />
  </fieldset>;
}

export function ProductFormFields() {
  const t = useTranslations("ProductEditor");
  const products = useTranslations("Products");
  const options = (values: readonly string[], group: string) => values.map((value) => ({ value, label: products(group + "." + value) }));
  const units = (values: readonly string[]) => values.map((value) => ({ value, label: t("units." + value) }));
  return <div className="@container">
    <Section id="product-essentials" title={t("essentials")} description={t("essentialsHelp")}>
      <Input name="name" label={t("name")} required hint={t("nameHelp")} />
      <Input name="category" label={t("category")} required options={options(categories, "categories")} />
      <Input name="craft_type" label={products("craftType")} required options={options(crafts, "crafts")} />
      <Input name="description" label={t("description")} multiline />
    </Section>
    <Section id="product-craft-details" title={products("craftDetails")} description={t("craftHelp")}>
      <Input name="production_technique" label={products("technique")} options={options(techniques, "techniques")} />
      <Choices name="materials" label={products("materialsLabel")} options={options(materials, "materials")} limit={5} />
      <Choices name="colours" label={products("coloursLabel")} options={options(colours, "colours")} limit={8} />
    </Section>
    <Section id="product-measurements" title={products("measurements")} description={t("measurementHelp")}>
      <Input name="length" label={products("length")} inputMode="decimal" />
      <Input name="width" label={products("width")} inputMode="decimal" />
      <Input name="height" label={products("height")} inputMode="decimal" />
      <Input name="dimension_unit" label={t("dimensionUnit")} options={units(dimensionUnits)} />
      <Input name="weight" label={products("weight")} inputMode="decimal" />
      <Input name="weight_unit" label={t("weightUnit")} options={units(weightUnits)} />
    </Section>
    <Section id="product-commercial" title={products("commercial")} description={t("commercialHelp")}>
      <Input name="selling_price" label={products("sellingPrice")} inputMode="decimal" />
      <Input name="production_cost" label={products("productionCost")} inputMode="decimal" />
      <Input name="currency" label={t("currency")} options={units(currencies)} />
      <Input name="minimum_order_quantity" label={products("minimumOrder")} inputMode="numeric" />
    </Section>
    <Section id="product-production" title={products("production")} description={t("productionHelp")}>
      <Input name="availability" label={products("availabilityLabel")} options={options(availability, "availability")} />
      <Input name="lead_time_days" label={products("leadTime")} inputMode="numeric" />
    </Section>
  </div>;
}
