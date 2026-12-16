"use client";

import { Tabs } from "@base-ui/react/tabs";
import { Tooltip } from "@base-ui/react/tooltip";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { CircleCheck, Info } from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function DialogExample() {
  const t = useTranslations("Design");
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" />}>{t("dialog.open")}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("dialog.title")}</DialogTitle>
          <DialogDescription>
            {t("dialog.description")}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm/relaxed">{t("dialog.note")}</p>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

export function TooltipExample() {
  const t = useTranslations("Design.tooltip");
  const descriptionId = useId();
  return (
    <Tooltip.Provider delay={350}>
      <Tooltip.Root>
        <Tooltip.Trigger type="button" className={cn(buttonVariants({ variant: "outline", size: "icon" }))}
          aria-label={t("label")} aria-describedby={descriptionId}>
          <Info aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal keepMounted>
          <Tooltip.Positioner sideOffset={8} collisionPadding={12} className="z-50">
            <Tooltip.Popup id={descriptionId} role="tooltip" className="max-w-[min(18rem,calc(100vw-1.5rem))] origin-(--transform-origin) rounded-lg border bg-popover px-3 py-2 text-sm/relaxed text-popover-foreground shadow-overlay motion-menu">
              {t("detail")}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

const sampleSeries = [
  { key: "batik", value: 80 },
  { key: "handloom", value: 64 },
  { key: "weaving", value: 52 },
  { key: "ceramics", value: 36 },
  { key: "woodwork", value: 24 },
] as const;

export function DataExample() {
  const t = useTranslations("Design.data");
  const format = useFormatter();

  return (
    <Card data-surface="workspace" className="bg-workspace-canvas">
      <CardContent>
        <Tabs.Root defaultValue="chart">
          <Tabs.List aria-label={t("title")} className="flex flex-wrap gap-1 border-b">
            <Tabs.Tab value="chart" className="tab-control">{t("chart")}</Tabs.Tab>
            <Tabs.Tab value="table" className="tab-control">{t("table")}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="chart" className="py-4">
            <figure aria-labelledby="sample-chart-title">
              <figcaption id="sample-chart-title" className="mb-3 text-sm font-semibold">{t("count")}</figcaption>
              <ul className="grid gap-3">
                {sampleSeries.map(({ key, value }, index) => (
                  <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm leading-relaxed">
                    <span className="wrap-anywhere">{t(`series.${key}`)}</span>
                    <span className="font-medium tabular-nums">{format.number(value)}</span>
                    <span aria-hidden="true" className="col-span-2 block h-2 rounded-sm bg-muted">
                      <span
                        className="motion-chart-enter block h-full rounded-sm"
                        style={{ backgroundColor: `var(--chart-${index + 1})`, inlineSize: `${value}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </figure>
          </Tabs.Panel>
          <Tabs.Panel value="table" className="py-4">
            <table className="data-table">
              <caption className="sr-only">{t("count")}</caption>
              <thead><tr><th scope="col" className="text-start">{t("craft")}</th><th scope="col" className="text-end">{t("count")}</th></tr></thead>
              <tbody>
                {sampleSeries.map(({ key, value }) => (
                  <tr key={key}>
                    <th scope="row" className="text-start font-medium">{t(`series.${key}`)}</th>
                    <td className="text-end">{format.number(value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tabs.Panel>
        </Tabs.Root>
      </CardContent>
    </Card>
  );
}

export function FormExample() {
  const t = useTranslations("Design");
  const markets = ["japan", "canada", "netherlands"].map((value) => ({ value, label: t(`form.${value}`) }));
  const [hasError, setHasError] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("studio") ?? "").trim();
    const invalid = name.length < 3;
    setHasError(invalid);
    setSubmitted(!invalid);
    if (invalid) event.currentTarget.querySelector<HTMLInputElement>("#preview-studio")?.focus();
  }

  return (
    <Card className="shadow-panel">
      <CardHeader><h3 className="font-semibold">{t("form.title")}</h3></CardHeader>
      <CardContent>
        <form noValidate onSubmit={handleSubmit} onChange={() => setSubmitted(false)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="preview-studio">{t("form.studio")}</Label>
              <Input
                id="preview-studio"
                name="studio"
                required
                placeholder={t("form.placeholder")}
                aria-invalid={hasError || undefined}
                aria-describedby={hasError ? "preview-studio-error" : undefined}
                onChange={(event) => {
                  if (hasError && event.target.value.trim().length >= 3) setHasError(false);
                }}
              />
              {hasError && (
                <p id="preview-studio-error" role="alert" className="text-sm text-destructive">
                  {t("form.error")}
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="preview-market">{t("form.market")}</Label>
              <Select name="market" items={markets} defaultValue="japan" onValueChange={() => setSubmitted(false)}>
                <SelectTrigger id="preview-market" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {markets.map((market) => <SelectItem key={market.value} value={market.value}>{market.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="preview-note">{t("form.note")}</Label>
            <Textarea id="preview-note" name="note" placeholder={t("form.notePlaceholder")} />
          </div>
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox id="preview-handmade" name="handmade" defaultChecked />
            <Label htmlFor="preview-handmade" className="min-h-11 cursor-pointer">{t("form.handmade")}</Label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit">{t("form.validate")}</Button>
            {submitted && <p role="status" className="text-sm font-medium text-success">{t("form.valid")}</p>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function ErrorExample() {
  const t = useTranslations("Design");
  const [recovered, setRecovered] = useState(false);
  return (
    <div className="flex h-full flex-col gap-2">
      <ErrorState
        title={t("previewError")}
        description={t("previewLoad")}
        onRetry={() => setRecovered(true)}
      />
      {recovered && (
        <Alert variant="success" role="status">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>{t("previewRestored")}</AlertTitle>
          <AlertDescription>{t("previewRetry")}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
