import {
  BadgeCheck, CircleDollarSign, Globe2, Images, ListChecks, Package,
  ScanSearch, ShieldCheck, Sparkles, Target,
} from "lucide-react";
import { useTranslations } from "next-intl";

import type { Business } from "@/features/business/onboarding-contract";

const capabilities = [
  { label: "products", Icon: Package },
  { label: "portfolio", Icon: Images },
  { label: "productUnderstanding", Icon: ScanSearch },
  { label: "marketMatching", Icon: Globe2 },
  { label: "pricing", Icon: CircleDollarSign },
  { label: "consultant", Icon: Sparkles },
  { label: "readiness", Icon: ShieldCheck },
] as const;

export function BusinessOverview({ displayName, business }: { displayName: string; business: Business }) {
  const t = useTranslations("Dashboard");
  const labels = useTranslations("Onboarding");
  const workspace = useTranslations("Workspace");
  const facts = [
    [labels("fields.business_type"), labels(`options.${business.business_type}`)],
    [labels("fields.district_code"), labels(`districts.${business.district_code}`)],
    [t("province"), labels(`provinces.${business.province_code}`)],
    [labels("fields.business_stage"), labels(`options.${business.business_stage}`)],
    [labels("fields.primary_craft"), labels(`options.${business.primary_craft}`)],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 md:space-y-8">
      <header className="space-y-3 rounded-xl border border-s-[3px] border-s-accent bg-card px-4 py-5 sm:px-7 sm:py-7">
        <h1 className="text-2xl/tight font-semibold tracking-tight sm:text-3xl/tight">{t("welcome", { name: displayName })}</h1>
        <p className="max-w-2xl text-sm/relaxed text-muted-foreground">{t("description")}</p>
        <p className="inline-flex max-w-full items-start gap-2 rounded-md bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground">
          <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0">{labels("completeTitle")}</span>
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="business-overview" className="min-w-0 rounded-xl border bg-card p-4 sm:p-6">
          <h2 id="business-overview" className="text-lg font-semibold">{t("business")}</h2>
          <dl>
            <div className="border-b py-3.5">
              <dt className="text-sm text-muted-foreground">{labels("fields.name")}</dt>
              <dd className="mt-1 text-xl font-semibold">{business.name}</dd>
            </div>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label} className="min-w-0 border-b py-3.5">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-medium">{value}</dd>
                </div>
              ))}
              {business.market_experience && (
                <div className="min-w-0 border-b py-3.5">
                  <dt className="text-sm text-muted-foreground">{labels("fields.market_experience")}</dt>
                  <dd className="mt-1 font-medium">{labels(`options.${business.market_experience}`)}</dd>
                </div>
              )}
            </div>
            {business.sales_channels.length > 0 && (
              <div className="pt-3.5">
                <dt className="text-sm text-muted-foreground">{labels("fields.sales_channels")}</dt>
                <dd className="mt-2">
                  <ul className="flex flex-wrap gap-2">
                    {business.sales_channels.map((code) => (
                      <li key={code} className="max-w-full rounded-md bg-muted px-2.5 py-1 text-sm font-medium">
                        {labels(`options.${code}`)}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section aria-labelledby="business-objectives" className="min-w-0 rounded-xl border bg-card p-4 sm:p-6">
          <h2 id="business-objectives" className="flex items-start gap-2 text-lg font-semibold">
            <Target aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            {labels("fields.objectives")}
          </h2>
          {business.objectives.length ? (
            <ul className="mt-3 divide-y">
              {business.objectives.map((code) => (
                <li key={code} className="flex items-start gap-2.5 py-3 text-sm font-medium">
                  <ListChecks aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                  {labels(`options.${code}`)}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm/relaxed text-muted-foreground">{t("noObjectives")}</p>}
        </section>
      </div>

      <section aria-labelledby="workspace-next" className="rounded-xl border bg-card p-4 sm:p-6">
        <h2 id="workspace-next" className="text-lg font-semibold">{t("next")}</h2>
        <p className="mt-1 max-w-2xl text-sm/relaxed text-muted-foreground">{t("nextDescription")}</p>
        <p className="mt-4 text-sm font-semibold text-primary">{workspace("upcoming")}</p>
        <ul className="mt-2 grid gap-x-6 sm:grid-cols-2 2xl:grid-cols-3">
          {capabilities.map(({ label, Icon }) => (
            <li key={label} className="flex min-w-0 items-start gap-2.5 border-t py-2.5 text-sm">
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {t(`capabilities.${label}`)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
