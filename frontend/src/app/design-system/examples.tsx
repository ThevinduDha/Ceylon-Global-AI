"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { CircleCheck } from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function DialogExample() {
  const t = useTranslations("Design");
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" />}>{t("dialog.open")}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-10">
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
