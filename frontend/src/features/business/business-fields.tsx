"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  businessStages, businessTypes, channelCodes, craftCodes, districtGroups, experienceCodes,
  objectiveCodes, objectiveLimit, provinceByDistrict, provinceCodes,
  type BusinessFormValues, type BusinessInput,
} from "./onboarding-contract";

const controlClass = "min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-70";
const choiceClass = "motion-control flex min-h-11 min-w-0 items-start gap-2.5 rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-relaxed hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:checked]:text-secondary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-75";

function SelectField({ label, error, children, ...props }: ComponentProps<"select"> & {
  label: string;
  error?: string;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={props.id}>{label}</Label>
      <select {...props} className={controlClass} aria-invalid={!!error} aria-describedby={error ? `${props.id}-error` : props["aria-describedby"]}>
        {children}
      </select>
      {error && <p className="text-sm text-destructive" id={`${props.id}-error`}>{error}</p>}
    </div>
  );
}

export function BusinessFields({ section, form }: {
  section: "essentials" | "experience";
  form: UseFormReturn<BusinessFormValues, unknown, BusinessInput>;
}) {
  const t = useTranslations("Onboarding");
  const { register, control, setValue, formState: { errors } } = form;
  const [district, experience, channels, objectives, primaryCraft, primaryCrafts] = useWatch({
    control, name: ["district_code", "market_experience", "sales_channels", "objectives", "primary_craft", "primary_crafts"],
  });
  const selectedCrafts = primaryCrafts ?? (primaryCraft ? [primaryCraft] : []);
  const province = district ? provinceByDistrict[district] : undefined;
  const selected = objectives ?? [];
  const objectivesFull = selected.length >= objectiveLimit;
  return (
    <>
    {section === "essentials" ? (
      <>
        <div className="space-y-2">
          <Label htmlFor="business-name">{t("fields.name")}</Label>
          <Input id="business-name" required autoComplete="organization" placeholder={t("namePlaceholder")}
            aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined}
            className="min-h-11 bg-background" {...register("name")} />
          {errors.name && <p id="name-error" className="text-sm text-destructive">{t("validation.name")}</p>}
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <SelectField id="business-type" label={t("fields.business_type")} required
            error={errors.business_type ? t("validation.choice") : undefined} {...register("business_type")}>
            <option value="">{t("choose")}</option>
            {businessTypes.map((code) => <option key={code} value={code}>{t(`options.${code}`)}</option>)}
          </SelectField>
          <SelectField id="business-stage" label={t("fields.business_stage")} required
            error={errors.business_stage ? t("validation.choice") : undefined} {...register("business_stage")}>
            <option value="">{t("choose")}</option>
            {businessStages.map((code) => <option key={code} value={code}>{t(`options.${code}`)}</option>)}
          </SelectField>
        </div>
        <div className="min-w-0 space-y-2">
          <SelectField id="operating-district" label={t("fields.district_code")} required
            aria-describedby={province ? "derived-province" : undefined}
            error={errors.district_code ? t("validation.choice") : undefined} {...register("district_code")}>
            <option value="">{t("choose")}</option>
            {provinceCodes.map((key) => (
              <optgroup key={key} label={t(`provinces.${key}`)}>
                {districtGroups[key].map((code) => <option key={code} value={code}>{t(`districts.${code}`)}</option>)}
              </optgroup>
            ))}
          </SelectField>
          {province && <p id="derived-province" aria-live="polite" className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <MapPin aria-hidden="true" className="size-4 shrink-0" /> {t("province", { province: t(`provinces.${province}`) })}
          </p>}
        </div>
        <fieldset className="min-w-0 space-y-2">
          <legend id="primary-crafts-label" className="mb-2 text-sm font-medium">{t("fields.primary_craft")}</legend>
          <input type="hidden" {...register("primary_craft")} />
          <details className="rounded-lg border border-input bg-background">
            <summary id="primary-crafts-toggle" className="min-h-11 cursor-pointer px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              aria-labelledby="primary-crafts-label primary-crafts-summary">
              <span id="primary-crafts-summary">{selectedCrafts.length ? selectedCrafts.map(code => t(`options.${code}`)).join(", ") : t("chooseCrafts")}</span>
            </summary>
            <div className="grid max-h-80 gap-1 overflow-y-auto border-t p-2 sm:grid-cols-2" aria-describedby="primary-crafts-help">
              {craftCodes.map(code => <label key={code} className={choiceClass}>
                <input type="checkbox" name="primary_crafts" value={code} checked={selectedCrafts.includes(code)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  onChange={event => {
                    const next = (event.target.checked ? [...selectedCrafts, code] : selectedCrafts.filter(value => value !== code)).sort();
                    setValue("primary_crafts", next, { shouldDirty: true, shouldValidate: true });
                    setValue("primary_craft", next[0], { shouldDirty: true, shouldValidate: true });
                    if (!next.includes("other_craft")) setValue("other_craft_detail", null, { shouldDirty: true });
                  }} />
                <span>{t(`options.${code}`)}</span>
              </label>)}
            </div>
          </details>
          <p id="primary-crafts-help" className="text-xs text-muted-foreground">{t("craftsHelp")}</p>
          {(errors.primary_craft || errors.primary_crafts) && <p id="craft-error" role="alert" className="text-sm text-destructive">{t("validation.choice")}</p>}
          {selectedCrafts.includes("other_craft") && <div className="space-y-2">
            <Label htmlFor="other-craft-detail">{t("otherCraftDetail")}</Label>
            <Input id="other-craft-detail" maxLength={100} {...register("other_craft_detail", { setValueAs: value => typeof value === "string" && value.trim() ? value : null })} />
            {errors.other_craft_detail && <p role="alert" className="text-sm text-destructive">{t("validation.choice")}</p>}
          </div>}
        </fieldset>
      </>
    ) : (
      <>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium">{t("fields.sales_channels")}</legend>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {channelCodes.map((code) => (
              <label key={code} className={choiceClass}>
                <input type="checkbox" value={code} className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={channels?.includes(code) ?? false}
                  onChange={(event) => setValue("sales_channels", event.target.checked
                    ? [...(channels ?? []), code] : (channels ?? []).filter((item) => item !== code), { shouldValidate: true, shouldDirty: true })} />
                <span>{t(`options.${code}`)}</span>
              </label>
            ))}
          </div>
          {errors.sales_channels && <p role="alert" className="mt-2 text-sm text-destructive">{t("validation.choice")}</p>}
        </fieldset>
        <SelectField id="market-experience" label={t("fields.market_experience")} value={experience ?? ""}
          error={errors.market_experience ? t("validation.choice") : undefined}
          onChange={(event) => {
            const value = experienceCodes.find((code) => code === event.target.value);
            setValue("market_experience", value ?? null, { shouldValidate: true, shouldDirty: true });
          }}>
          <option value="">{t("unspecified")}</option>
          {experienceCodes.map((code) => <option key={code} value={code}>{t(`options.${code}`)}</option>)}
        </SelectField>
        <fieldset className="min-w-0" aria-describedby="objective-count">
          <legend className="text-sm font-medium">{t("fields.objectives")}</legend>
          <p id="objective-count" role="status" className="mb-2 mt-1 text-sm text-muted-foreground">
            {t("selected", { count: selected.length, max: objectiveLimit })}
          </p>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {objectiveCodes.map((code) => (
              <label key={code} className={choiceClass}>
                <input type="checkbox" value={code} className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={selected.includes(code)} disabled={objectivesFull && !selected.includes(code)}
                  onChange={(event) => setValue("objectives", event.target.checked
                    ? [...selected, code] : selected.filter((item) => item !== code), { shouldValidate: true, shouldDirty: true })} />
                <span>{t(`options.${code}`)}</span>
              </label>
            ))}
          </div>
          {errors.objectives && <p role="alert" className="mt-2 text-sm text-destructive">{t("validation.objectives")}</p>}
        </fieldset>
      </>
    )}
    </>
  );
}
