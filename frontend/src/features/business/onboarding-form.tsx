"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, CircleAlert, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  businessInputSchema, businessStages, businessTypes, channelCodes, craftCodes, districtGroups,
  experienceCodes, objectiveCodes, objectiveLimit, provinceByDistrict, provinceCodes, requiredFields,
  submissionSchema, type BusinessFormValues, type BusinessInput, type SubmissionResult,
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

async function submitBusiness(values: BusinessInput): Promise<SubmissionResult> {
  try {
    const response = await fetch("/onboarding/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    const result = submissionSchema.safeParse(await response.json());
    if (result.success && (result.data.status === "complete") === response.ok) return result.data;
  } catch {
    // A lost response does not establish whether the write committed.
  }
  return { status: "error", code: "SERVICE_UNAVAILABLE", uncertain: true };
}

type SubmissionError = Extract<SubmissionResult, { status: "error" }>;

export function OnboardingForm() {
  const t = useTranslations("Onboarding");
  const router = useRouter();
  const [section, setSection] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SubmissionError>();
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const previousSection = useRef(0);
  const requestInFlight = useRef(false);
  const retryInput = useRef<BusinessInput | null>(null);
  const { register, control, trigger, handleSubmit, setValue, formState: { errors } } =
    useForm<BusinessFormValues, unknown, BusinessInput>({
      resolver: zodResolver(businessInputSchema),
      mode: "onChange",
      defaultValues: { name: "", market_experience: null, sales_channels: [], objectives: [] },
    });
  const [district, experience, channels, objectives] = useWatch({
    control, name: ["district_code", "market_experience", "sales_channels", "objectives"],
  });
  const province = district ? provinceByDistrict[district] : undefined;
  const selected = objectives ?? [];
  const objectivesFull = selected.length >= objectiveLimit;
  const destination = error?.code === "AUTH_REQUIRED" || error?.code === "FORBIDDEN" ? "/login"
    : error?.code === "PROFILE_REQUIRED" ? "/account"
    : error?.code === "ONBOARDING_ALREADY_COMPLETE" ? "/dashboard" : undefined;
  const readOnly = pending || !!error?.uncertain || !!destination;

  useEffect(() => {
    if (previousSection.current !== section) {
      previousSection.current = section;
      heading.current?.focus();
    }
  }, [section]);

  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  async function save(values: BusinessInput) {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setPending(true);
    setError(undefined);
    const result = await submitBusiness(values);
    if (result.status === "complete") {
      router.replace("/dashboard");
      return;
    }
    retryInput.current = result.uncertain ? values : null;
    requestInFlight.current = false;
    setError(result);
    setPending(false);
  }

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current || destination) return;
    if (section === 0) {
      if (await trigger(requiredFields, { shouldFocus: true })) setSection(1);
      return;
    }
    if (retryInput.current) {
      await save(retryInput.current);
      return;
    }
    await handleSubmit(save)(event);
  }

  const sections = [t("essentials"), t("experience")];

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,16.5rem)_minmax(0,1fr)] lg:gap-9">
      <aside className="min-w-0 space-y-4 lg:space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("description")}</p>
        </div>
        <ol aria-label={t("progress")} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {sections.map((label, index) => (
            <li key={index} aria-current={index === section ? "step" : undefined}
              className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm aria-[current=step]:border-primary aria-[current=step]:bg-secondary aria-[current=step]:text-secondary-foreground">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-muted font-medium text-foreground">
                {index < section ? <Check className="size-4" /> : index + 1}
              </span>
              <span className="min-w-0 font-medium">{label}{index < section && <span className="sr-only"> — {t("stepDone")}</span>}</span>
            </li>
          ))}
        </ol>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("unsaved")}</p>
      </aside>

      <form noValidate onSubmit={advance} aria-busy={pending} className="min-w-0 overflow-hidden rounded-xl border border-border border-t-2 border-t-accent bg-card">
        <div className="min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
          <header>
            <p role="status" className="text-xs font-semibold text-primary">{t("step", { step: section + 1, total: 2 })}</p>
            <h2 ref={heading} tabIndex={-1} className="mt-1 text-xl font-semibold sm:text-2xl">{sections[section]}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{t(section === 0 ? "essentialsHint" : "optionalHint")}</p>
          </header>

          {error && (
            <div role="alert" tabIndex={-1} ref={alert} className="rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive">
              <div className="flex items-start gap-2">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <p>{t(`errors.${error.code}`)}{error.uncertain && <> {t("retryHint")}</>}</p>
              </div>
              {destination && <Link replace prefetch={false} href={destination} className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
                {t(destination === "/login" ? "loginLink" : destination === "/dashboard" ? "dashboardLink" : "accountLink")}
              </Link>}
            </div>
          )}

          <fieldset disabled={readOnly} className="min-w-0 space-y-5">
            {section === 0 ? (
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
                  <legend className="mb-2 text-sm font-medium">{t("fields.primary_craft")}</legend>
                  <div className="grid min-w-0 gap-2 sm:grid-cols-3">
                    {craftCodes.map((code) => (
                      <label key={code} className={choiceClass}>
                        <input type="radio" value={code} required
                          aria-describedby={errors.primary_craft ? "craft-error" : undefined}
                          className="mt-0.5 size-4 shrink-0 accent-primary" {...register("primary_craft")} />
                        <span>{t(`options.${code}`)}</span>
                      </label>
                    ))}
                  </div>
                  {errors.primary_craft && <p id="craft-error" className="text-sm text-destructive">{t("validation.choice")}</p>}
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
                            ? [...(channels ?? []), code] : (channels ?? []).filter((item) => item !== code), { shouldValidate: true })} />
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
                    setValue("market_experience", value ?? null, { shouldValidate: true });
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
                            ? [...selected, code] : selected.filter((item) => item !== code), { shouldValidate: true })} />
                        <span>{t(`options.${code}`)}</span>
                      </label>
                    ))}
                  </div>
                  {errors.objectives && <p role="alert" className="mt-2 text-sm text-destructive">{t("validation.objectives")}</p>}
                </fieldset>
              </>
            )}
          </fieldset>
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t bg-muted/40 px-4 py-4 sm:px-6">
          {section === 1 && <Button type="button" variant="outline" className="me-auto max-w-full whitespace-normal" disabled={readOnly}
            onClick={() => { setError(undefined); setSection(0); }}>
            <ArrowLeft aria-hidden="true" /> {t("back")}
          </Button>}
          {!destination && <Button type="submit" loading={pending} className="max-w-full whitespace-normal">
            {pending ? t("saving") : section === 0 ? t("continue") : error?.uncertain ? t("retry") : t("submit")}
            {!pending && section === 0 && <ArrowRight aria-hidden="true" />}
          </Button>}
        </footer>
      </form>
    </div>
  );
}
