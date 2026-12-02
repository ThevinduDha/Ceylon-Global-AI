"use client";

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

const markets = [
  { value: "japan", label: "Japan" },
  { value: "canada", label: "Canada" },
  { value: "netherlands", label: "Netherlands" },
];

export function DialogExample() {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" />}>Open example dialog</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-10">
          <DialogTitle>Preview a market note</DialogTitle>
          <DialogDescription>
            This fictional note shows how a dialog presents supporting details while keeping your place on the page.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm/relaxed">Sample note: include materials and dimensions when preparing a woven goods listing.</p>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

export function FormExample() {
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
      <CardHeader><h3 className="font-semibold">Sample form</h3></CardHeader>
      <CardContent>
        <form noValidate onSubmit={handleSubmit} onChange={() => setSubmitted(false)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="preview-studio">Studio name</Label>
              <Input
                id="preview-studio"
                name="studio"
                required
                placeholder="e.g. Lotus Weavers"
                aria-invalid={hasError || undefined}
                aria-describedby={hasError ? "preview-studio-error" : undefined}
                onChange={(event) => {
                  if (hasError && event.target.value.trim().length >= 3) setHasError(false);
                }}
              />
              {hasError && (
                <p id="preview-studio-error" role="alert" className="text-sm text-destructive">
                  Enter at least 3 characters.
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="preview-market">Target market</Label>
              <Select name="market" items={markets} defaultValue="japan" onValueChange={() => setSubmitted(false)}>
                <SelectTrigger id="preview-market" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {markets.map((market) => <SelectItem key={market.value} value={market.value}>{market.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="preview-note">Product note</Label>
            <Textarea id="preview-note" name="note" placeholder="Describe the materials or technique." />
          </div>
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox id="preview-handmade" name="handmade" defaultChecked />
            <Label htmlFor="preview-handmade" className="min-h-11 cursor-pointer">Made by hand</Label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit">Validate sample</Button>
            {submitted && <p role="status" className="text-sm font-medium text-success">Sample fields are valid.</p>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function ErrorExample() {
  const [recovered, setRecovered] = useState(false);
  return (
    <div className="flex h-full flex-col gap-2">
      <ErrorState
        title="Preview unavailable"
        description="The sample summary could not load."
        onRetry={() => setRecovered(true)}
      />
      {recovered && (
        <Alert variant="success" role="status">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>Preview restored</AlertTitle>
          <AlertDescription>The simulated retry succeeded.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
