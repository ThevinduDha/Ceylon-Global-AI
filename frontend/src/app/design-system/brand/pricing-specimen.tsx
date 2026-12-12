"use client";

import { Tabs } from "@base-ui/react/tabs";
import { FileSearch, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EmptyState } from "@/components/shared/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const amounts = { production: 1400, packaging: 250, shipping: 550 } as const;
const tab = "motion-control min-h-11 max-w-full border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground data-active:border-primary data-active:text-primary hover:bg-secondary focus-visible:-outline-offset-2";

export function PricingSpecimen({ locale }: { locale: string }) {
  const t = useTranslations("BrandFoundation");
  const rows = (Object.keys(amounts) as (keyof typeof amounts)[]).map((item) => ({ item: t(item), amount: amounts[item] }));
  const number = new Intl.NumberFormat(locale);
  const format = (value: number) => number.format(value);

  return <section aria-labelledby="pricing-specimen" className="min-w-0 border-t bg-muted/35 p-5 sm:p-7 lg:border-s lg:border-t-0 xl:p-9">
    <div className="min-w-0 space-y-5">
      <div className="space-y-2">
        <h3 id="pricing-specimen" className="type-section">{t("pricing")}</h3>
        <p className="text-sm/relaxed text-muted-foreground">{t("pricingDescription")}</p>
      </div>
      <Tabs.Root defaultValue="costs">
        <Tabs.List className="flex flex-wrap gap-x-3 border-b" aria-label={t("pricing")}>
          <Tabs.Tab value="costs" className={tab}>{t("costs")}</Tabs.Tab>
          <Tabs.Tab value="evidence" className={tab}>{t("evidence")}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="costs" className="space-y-4 pt-4">
          <figure aria-labelledby="specimen-chart-label" className="min-w-0">
            <figcaption id="specimen-chart-label" className="flex items-center gap-2 text-sm text-muted-foreground">
              <span aria-hidden="true" className="size-2.5 bg-chart-1" />{t("amountLkr")}
            </figcaption>
            <div className="mt-2 h-42 min-w-0" data-testid="brand-chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={rows} layout="vertical" margin={{ top: 2, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={format} />
                  <YAxis type="category" dataKey="item" width={locale === "en" ? 80 : 100} axisLine={false} tickLine={false} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
                  <Tooltip cursor={{ fill: "var(--secondary)" }} animationDuration={0}
                    contentStyle={{ background: "var(--popover)", borderColor: "var(--border)", color: "var(--popover-foreground)", borderRadius: "var(--radius)" }}
                    itemStyle={{ color: "var(--foreground)" }} formatter={(value) => [typeof value === "number" ? format(value) : value, t("amountLkr")]} />
                  <Bar dataKey="amount" name={t("amountLkr")} barSize={20} radius={[0, 2, 2, 0]} fill="var(--chart-1)" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </figure>
          <table className="data-table">
            <caption className="sr-only">{t("costs")}</caption>
            <thead><tr><th scope="col" className="text-start">{t("costItem")}</th><th scope="col" className="text-end">{t("amountLkr")}</th></tr></thead>
            <tbody>{rows.map(({ item, amount }) => <tr key={item}>
              <th scope="row" className="text-start font-medium">{item}</th><td className="text-end">{format(amount)}</td>
            </tr>)}</tbody>
            <tfoot><tr><th scope="row" className="text-start font-semibold">{t("total")}</th>
              <td className="text-end font-semibold">{format(rows.reduce((sum, row) => sum + row.amount, 0))}</td></tr></tfoot>
          </table>
        </Tabs.Panel>
        <Tabs.Panel value="evidence" className="space-y-4 pt-4">
          <Alert variant="information" role="status"><Info aria-hidden="true" />
            <AlertTitle>{t("fixtureLabel")}</AlertTitle><AlertDescription>{t("fixtureDisclosure")}</AlertDescription>
          </Alert>
          <EmptyState title={t("noEvidenceTitle")} description={t("noEvidenceDescription")} icon={<FileSearch />} />
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  </section>;
}
