"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type Market, type Output, tradeIndicators } from "./contract";
import { heading, panel, useMarketLabels } from "./presentation";

const years = [2021, 2022, 2023, 2024, 2025];

export function TradeContext({ destination, observations, showChart }: {
  destination: Market; observations: NonNullable<Output<"availability">["trade_context"]>["observations"] | undefined;
  showChart: boolean;
}) {
  const { t, locale, formatDate } = useMarketLabels();
  const year = new Intl.NumberFormat(locale, { useGrouping: false });
  const volume = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const share = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

  return <section className={panel + " space-y-4"}>
    <div>
      <h3 className={heading}>{t("tradeContext.title", { destination: t("markets." + destination) })}</h3>
      <p className="mt-1 max-w-prose text-sm/relaxed text-muted-foreground">{t("tradeContext.limit")}</p>
    </div>
    {observations?.length ? <>
      <div>
        <p className="text-sm font-medium">{t("tradeContext.retained")}</p>
        <p className="text-sm text-muted-foreground">{t("tradeContext.retrievedExplanation")}</p>
      </div>
      <div className="grid gap-4 min-[1180px]:grid-cols-3">
        {tradeIndicators.map((indicator, index) => {
          const isShare = indicator === "NE.TRD.GNFS.ZS";
          const rows = new Map(observations.filter((row) => row.indicator_code === indicator)
            .map((row) => [row.reporting_year, row]));
          const label = t("tradeContext." + (["imports", "exports", "openness"] as const)[index]);
          const unit = t(isShare ? "tradeContext.percent" : "tradeContext.usd");
          const trend = years.map((value) => ({
            year: year.format(value),
            amount: rows.get(value)?.observed_value == null ? null : Number(rows.get(value)?.observed_value),
          }));
          const canPlot = showChart && trend.filter((point) => point.amount !== null).length > 1;
          return <div key={indicator} className="min-w-0 rounded-md border p-3">
            {canPlot && <figure className="mb-3 space-y-2" aria-label={label + " · " + unit}>
              <figcaption className="text-xs font-semibold text-muted-foreground">{label} · {unit}</figcaption>
              <div className="h-36 min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={trend} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis width={47} domain={[0, "auto"]} tickCount={4} tickFormatter={(value: number) => isShare ? share.format(value) + "%" : compact.format(value)}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(value) => typeof value === "number" ? [(isShare ? share : volume).format(value), unit] : [t("tradeContext.missing"), unit]}
                      contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", borderColor: "var(--border)", borderRadius: "6px" }}
                      itemStyle={{ color: "var(--popover-foreground)" }} isAnimationActive={false} />
                    <Line dataKey="amount" name={label} type="linear" stroke="var(--chart-1)" strokeWidth={2}
                      connectNulls={false} dot={{ r: 3, fill: "var(--chart-1)" }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>}
            <table className="data-table table-fixed text-start">
            <caption className="pb-2 text-start font-semibold">
              <a className="text-primary underline underline-offset-4" href={"https://data.worldbank.org/indicator/" + indicator}>{label}</a>
            </caption>
            <thead className="border-y bg-secondary text-xs text-secondary-foreground">
              <tr>
                <th scope="col" className="w-[23%] px-1 py-2 text-start font-medium whitespace-nowrap">{t("tradeContext.year")}</th>
                <th scope="col" className="w-[43%] py-2 text-end font-medium">{t(isShare ? "tradeContext.percent" : "tradeContext.usd")}</th>
                <th scope="col" className="py-2 text-end font-medium">{t("tradeContext.retrieved")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {years.map((value) => {
                const row = rows.get(value);
                return <tr key={value} className="align-top tabular-nums">
                  <th scope="row" className="px-1 py-2 text-start font-medium">{year.format(value)}</th>
                  <td className="wrap-anywhere py-2 ps-1 text-end">
                    {row?.observed_value == null ? t("tradeContext.missing") : (isShare ? share : volume).format(Number(row.observed_value))}
                  </td>
                  <td className="py-2 ps-1 text-end text-xs text-muted-foreground">{row && formatDate(row.retrieved_at)}</td>
                </tr>;
              })}
            </tbody>
            </table>
          </div>;
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("tradeContext.source")} {" "}
        <a className="text-primary underline underline-offset-4" href="https://data.worldbank.org/summary-terms-of-use">{t("tradeContext.terms")}</a>
      </p>
    </> : <p role="status" className="text-sm text-muted-foreground">{t("tradeContext.unavailable")}</p>}
  </section>;
}
