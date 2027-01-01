"use client";

import { useTranslations } from "next-intl";
import { useFormContext, useWatch } from "react-hook-form";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import type { BusinessCraft } from "@/features/business/onboarding-contract";
import type { ProductDetail } from "./product-contract";
import { businessCategoryOptions, profileForCategory } from "./craft-profiles";
import { availability, colours, currencies, dimensionUnits, volumeUnits, weightUnits, type ProductFormValues } from "./product-edit-contract";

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

export function ProductFormFields({ primaryCrafts, originalCategory }: {
  primaryCrafts?: readonly BusinessCraft[]; originalCategory?: ProductDetail["category"];
}) {
  const t = useTranslations("ProductEditor");
  const products = useTranslations("Products");
  const { register, control, setValue, getValues } = useFormContext<ProductFormValues>();
  const category = useWatch({ control, name: "category" });
  const selectedMaterials = useWatch({ control, name: "materials" }) ?? [];
  const selectedColours = useWatch({ control, name: "colours" }) ?? [];
  const technique = useWatch({ control, name: "production_technique" });
  const sellingUnit = useWatch({ control, name: "selling_unit" });
  const volume = useWatch({ control, name: "volume" });
  const profile = profileForCategory(category);
  const previousCategory = useRef(category);
  useEffect(() => {
    if (previousCategory.current === category) return;
    previousCategory.current = category;
    const next = profileForCategory(category);
    setValue("craft_type", category ? next.craft : "", { shouldDirty: true, shouldValidate: true });
    setValue("materials", [], { shouldDirty: true });
    setValue("colours", [], { shouldDirty: true });
    for (const name of ["production_technique", "length", "width", "height", "dimension_unit", "weight", "weight_unit",
      "volume", "volume_unit", "selling_price", "production_cost", "currency", "minimum_order_quantity", "availability", "lead_time_days"] as const) {
      setValue(name, "", { shouldDirty: true });
    }
    setValue("selling_unit", category ? next.sellingUnits[0] : "", { shouldDirty: true });
  }, [category, setValue]);

  const options = (values: readonly string[], group: string) => values.map(value => ({ value, label: products(group + "." + value) }));
  const units = (values: readonly string[]) => values.map(value => ({ value, label: t("units." + value) }));
  const choices = businessCategoryOptions(primaryCrafts, originalCategory);
  const single = primaryCrafts?.length === 1 && (!originalCategory || originalCategory === choices[0].value);
  const categoryOptions = choices.map(choice => ({ value: choice.value,
    label: choice.craft ? t("primaryCraftLabels." + choice.craft) : products("categories." + choice.value) }));
  const materialOptions = [...new Set([...profile.materials, ...selectedMaterials])];
  const techniqueOptions = [...new Set<string>([...profile.techniques, ...(technique ? [technique] : [])])];
  const sellingOptions = [...new Set<string>([...profile.sellingUnits, ...(sellingUnit ? [sellingUnit] : [])])];
  const packaged = profile.group === "food" || profile.group === "herbal";
  const visibleDimensions = (["length", "width", "height"] as const).filter(name => profile.dimensions.includes(name) || Boolean(getValues(name)));
  return <div className="@container">
    <Section id="product-essentials" title={t("essentials")} description={t(single ? "essentialsHelpSingle" : "essentialsHelp")}>
      <Input name="name" label={t("name")} required hint={t("nameHelp")} />
      {single ? <><input type="hidden" {...register("category")} />
        <p className="text-sm text-muted-foreground">{t("selectedCraft", { craft: categoryOptions[0].label })}</p></>
        : <Input name="category" label={t("category")} required options={categoryOptions} hint={t("categoryChangeHelp")} />}
      <input type="hidden" {...register("craft_type")} />
      <Input name="description" label={t("description")} multiline />
    </Section>
    <Section id="product-craft-details" title={products("craftDetails")} description={t("craftHelpByGroup." + profile.group)}>
      <Input name="production_technique" label={packaged ? t("preparationTechnique") : products("technique")} options={options(techniqueOptions, "techniques")} />
      <Choices name="materials" label={packaged ? t("ingredients") : products("materialsLabel")} options={options(materialOptions, "materials")} limit={5} />
      {(profile.colours || selectedColours.length > 0) && <Choices name="colours" label={products("coloursLabel")} options={options(colours, "colours")} limit={8} />}
    </Section>
    <Section id="product-measurements" title={products("measurements")} description={t("measurementHelpByGroup." + profile.group)}>
      {visibleDimensions.map(name => <Input key={name} name={name} label={products(name)} inputMode="decimal" />)}
      {visibleDimensions.length > 0 && <Input name="dimension_unit" label={t("dimensionUnit")} options={units(dimensionUnits)} />}
      <Input name="weight" label={packaged ? t("netWeight") : products("weight")} inputMode="decimal" />
      <Input name="weight_unit" label={t("weightUnit")} options={units(weightUnits)} />
      {(profile.volume || volume) && <><Input name="volume" label={t("volume")} inputMode="decimal" />
        <Input name="volume_unit" label={t("volumeUnit")} options={units(volumeUnits)} /></>}
    </Section>
    <Section id="product-commercial" title={products("commercial")} description={t("commercialHelpByGroup." + profile.group)}>
      <Input name="selling_unit" label={t("sellingUnit")} options={sellingOptions.map(value => ({ value, label: t("sellingUnits." + value) }))} />
      <Input name="selling_price" label={products("sellingPrice")} inputMode="decimal" hint={t("pricePerUnitHelp")} />
      <Input name="production_cost" label={products("productionCost")} inputMode="decimal" />
      <Input name="currency" label={t("currency")} options={units(currencies)} />
      <Input name="minimum_order_quantity" label={products("minimumOrder")} inputMode="numeric" />
    </Section>
    <Section id="product-production" title={products("production")} description={t("productionHelpByGroup." + profile.group)}>
      <Input name="availability" label={packaged ? t("packagingAvailability") : products("availabilityLabel")}
        options={packaged ? availability.map(value => ({ value, label: t("packagingOptions." + value) })) : options(availability, "availability")} />
      <Input name="lead_time_days" label={packaged ? t("preparationDays") : products("leadTime")} inputMode="numeric" />
    </Section>
  </div>;
}
