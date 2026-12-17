"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = { label: string; value: number | null; status?: string };

const series = { blue: "var(--chart-1)", emerald: "var(--chart-2)", violet: "var(--chart-4)", cyan: "var(--chart-5)" };

export function DashboardChart({ title, rows, unit, maximum, tone = "blue" }: {
  title: string; rows: Row[]; unit?: string; maximum?: number; tone?: keyof typeof series;
}) {
  const t = useTranslations("ActorDashboard");
  const format = useFormatter();
  const chart = rows.filter((row) => row.value !== null);
  const display = (value: number) => format.number(value, { maximumFractionDigits: 1 });
  const metric = unit ?? t("count");
  const gradient = useId();
  return <figure className="workspace-panel dashboard-chart min-w-0 space-y-3 p-4 sm:p-5">
    <figcaption className="text-base/relaxed font-semibold text-balance sm:text-lg">{title}</figcaption>
    {chart.length > 0 && <div aria-hidden="true" className="min-w-0" style={{ height: Math.max(112, chart.length * 30 + 32) }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart layout="vertical" data={chart} accessibilityLayer={false} margin={{ right: 12, top: 4 }}>
          <defs><linearGradient id={gradient} x1="0%" x2="100%">
            <stop offset="0%" stopColor={series[tone]} stopOpacity={.68} />
            <stop offset="100%" stopColor={series[tone]} />
          </linearGradient></defs>
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis type="number" domain={[0, maximum ?? "auto"]} tickFormatter={display}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false}
            axisLine={{ stroke: "var(--border)" }} allowDecimals={Boolean(unit)} />
          <YAxis type="category" dataKey="label" hide />
          <Tooltip formatter={(value) => typeof value === "number" ? [display(value), metric] : ["", ""]}
            cursor={{ fill: "var(--muted)" }} wrapperStyle={{ maxWidth: "100%" }}
            contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", borderColor: "var(--border)",
              borderRadius: "var(--radius-md)", boxShadow: "var(--panel-shadow)", whiteSpace: "normal" }} itemStyle={{ color: "inherit" }} labelStyle={{ fontWeight: 600 }} />
          <Bar dataKey="value" name={metric} fill={`url(#${gradient})`} radius={[0, 6, 6, 0]} isAnimationActive={false} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>}
    {rows.length ? <table className="actor-dashboard-table text-sm" aria-label={title}><tbody>
      {rows.map(({ label, value, status }) => <tr key={label}>
        <th scope="row">{label}</th><td className="tabular-nums">{value === null ? status ?? t("unavailableShort") : <>
          {display(value)}{unit ? ` ${unit}` : ""}{status && <span className="ms-2 text-xs text-muted-foreground">{status}</span>}
        </>}</td>
      </tr>)}
    </tbody></table> : <p role="status" className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
  </figure>;
}
