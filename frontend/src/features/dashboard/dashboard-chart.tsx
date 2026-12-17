"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = { label: string; value: number | null; status?: string };

export function DashboardChart({ title, rows, unit, maximum }: { title: string; rows: Row[]; unit?: string; maximum?: number }) {
  const t = useTranslations("ActorDashboard");
  const format = useFormatter();
  const chart = rows.filter((row) => row.value !== null);
  const display = (value: number) => format.number(value, { maximumFractionDigits: 1 });
  return <figure className="workspace-panel min-w-0 space-y-3 p-4 sm:p-5">
    <figcaption className="type-section">{title}</figcaption>
    {chart.length > 0 && <div aria-hidden="true" className="h-36 min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart layout="vertical" data={chart} accessibilityLayer={false} margin={{ right: 8, top: 2 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" domain={[0, maximum ?? "auto"]} tickFormatter={display}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} allowDecimals={Boolean(unit)} />
          <YAxis type="category" dataKey="label" hide />
          <Tooltip formatter={(value) => typeof value === "number" ? [display(value), unit ?? t("count")] : ["", ""]}
            cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", borderColor: "var(--border)" }} />
          <Bar dataKey="value" name={unit ?? t("count")} fill="var(--chart-1)" radius={[0, 3, 3, 0]} isAnimationActive={false} maxBarSize={23} />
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
