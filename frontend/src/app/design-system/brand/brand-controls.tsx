"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function BrandControls() {
  const t = useTranslations("BrandFoundation");
  const a11y = useTranslations("Accessibility");
  const [name, setName] = useState(t("sampleName"));
  const [material, setMaterial] = useState("cotton");
  const [includeMaterial, setIncludeMaterial] = useState(true);
  const [notes, setNotes] = useState(t("sampleNotes"));
  const materials = [
    { value: "cotton", label: t("cotton") },
    { value: "silk", label: t("silk") },
  ];

  return <section aria-labelledby="catalogue-specimen" className="min-w-0 space-y-6 p-5 sm:p-7 xl:p-9">
    <div className="space-y-2">
      <h3 id="catalogue-specimen" className="type-section">{t("catalogue")}</h3>
      <p className="text-sm/relaxed text-muted-foreground">{t("catalogueDescription")}</p>
    </div>
    <div className="grid min-w-0 gap-5">
      <div className="grid min-w-0 gap-2">
        <Label htmlFor="specimen-name">{t("productName")}</Label>
        <Input id="specimen-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} />
      </div>
      <div className="grid min-w-0 gap-2">
        <Label id="specimen-material-label">{t("material")}</Label>
        <Select items={materials} value={material} onValueChange={(value) => { if (value) setMaterial(value); }}>
          <SelectTrigger aria-labelledby="specimen-material-label" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {materials.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid min-w-0 gap-2">
        <Label htmlFor="specimen-notes">{t("notes")}</Label>
        <Textarea id="specimen-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={220} />
      </div>
      <label htmlFor="specimen-owner" className="flex min-h-11 w-fit items-center gap-2.5 text-sm font-medium">
        <Checkbox id="specimen-owner" checked={includeMaterial} onCheckedChange={setIncludeMaterial} />{t("includeDetails")}
      </label>
    </div>
    <Dialog>
      <DialogTrigger render={<Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal" />} disabled={!name.trim()}>{t("review")}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{name.trim() || t("catalogue")}</DialogTitle>
          <DialogDescription>{t("reviewDescription")}</DialogDescription>
        </DialogHeader>
        {includeMaterial && <dl className="flex flex-wrap gap-x-2 border-t pt-3 text-sm">
          <dt className="text-muted-foreground">{t("material")}</dt><dd>{materials.find(({ value }) => value === material)?.label}</dd>
        </dl>}
        {notes.trim() && <p className="whitespace-pre-wrap wrap-anywhere">{notes}</p>}
        <DialogFooter><DialogClose render={<Button variant="outline" />}>{a11y("close")}</DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
