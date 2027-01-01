"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";

import type { BusinessCraft } from "@/features/business/onboarding-contract";
import { craftProfiles } from "./craft-profiles";
import { Button } from "@/components/ui/button";
import { admissionRedirect, matchesInput, productRequest, readLatest, type ProductAttempt } from "./product-change-client";
import { ProductConfirm } from "./product-confirm";
import type { ProductDetail } from "./product-contract";
import { productFormSchema, productFormValues, type MutationError, type ProductFormValues, type ProductInput } from "./product-edit-contract";
import { ProductFormFields } from "./product-form-fields";
import { ProductImageEditor } from "./product-image-editor";

type Save = { request: ProductAttempt; input: ProductInput; revision?: number };
const fieldLabels: Record<keyof ProductFormValues, string> = {
  volume: "volume", volume_unit: "volumeUnit", selling_unit: "sellingUnit",
  name: "name", category: "category", craft_type: "Products.craftType", description: "description", materials: "Products.materialsLabel",
  colours: "Products.coloursLabel", production_technique: "Products.technique", length: "Products.length", width: "Products.width",
  height: "Products.height", dimension_unit: "dimensionUnit", weight: "Products.weight", weight_unit: "weightUnit",
  selling_price: "Products.sellingPrice", production_cost: "Products.productionCost", currency: "currency",
  minimum_order_quantity: "Products.minimumOrder", availability: "Products.availabilityLabel", lead_time_days: "Products.leadTime",
};
const vocabularies: Partial<Record<keyof ProductFormValues, string>> = {
  category: "categories", craft_type: "crafts", materials: "materials", colours: "colours", production_technique: "techniques",
  selling_unit: "sellingUnits", volume_unit: "units",
  availability: "availability", dimension_unit: "units", weight_unit: "units", currency: "units",
};
const actionClass = "min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";
const editorSectionIds = ["product-essentials", "product-craft-details", "product-measurements",
  "product-commercial", "product-production", "product-form-actions", "product-images"];

export function ProductEditor({ product, primaryCrafts, returnHref, returnLabel }: { product?: ProductDetail; primaryCrafts?: BusinessCraft[]; returnHref?: string; returnLabel?: string }) {
  const t = useTranslations("ProductEditor");
  const products = useTranslations("Products");
  const router = useRouter();
  const [current, setCurrent] = useState(product);
  const [latest, setLatest] = useState<ProductDetail>();
  const [error, setError] = useState<MutationError>();
  const [busy, setBusy] = useState(false);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [imagesPending, setImagesPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState<Save>();
  const [discard, setDiscard] = useState(false);
  const [activeSection, setActiveSection] = useState(editorSectionIds[0]);
  const lock = useRef(false);
  const created = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const defaults = productFormValues(product);
  if (!product && primaryCrafts?.length === 1) {
    const profile = craftProfiles[primaryCrafts[0]];
    defaults.category = profile.category;
    defaults.craft_type = profile.craft;
    defaults.selling_unit = profile.sellingUnits[0];
  }
  const form = useForm<ProductFormValues, unknown, ProductInput>({ resolver: zodResolver(productFormSchema), defaultValues: defaults, shouldFocusError: false });
  const { isDirty } = form.formState;
  const cancelHref = returnHref ?? (current ? "/products/" + current.id : "/products");

  useEffect(() => {
    const sections = editorSectionIds.map((id) => document.getElementById(id)).filter((node) => node !== null);
    function updateSection() {
      const last = sections.at(-1);
      const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const current = atBottom ? last : sections.findLast((section) => section.getBoundingClientRect().top <= 96);
      setActiveSection(current?.id ?? editorSectionIds[0]);
    }
    updateSection();
    window.addEventListener("scroll", updateSection, { passive: true });
    window.addEventListener("resize", updateSection);
    return () => {
      window.removeEventListener("scroll", updateSection);
      window.removeEventListener("resize", updateSection);
    };
  }, [product?.id]);

  useEffect(() => {
    if (error || conflict || pending) feedback.current?.focus();
  }, [error, conflict, pending]);

  useEffect(() => {
    if (!isDirty && !pending && !busy && !imagesBusy && !imagesPending) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, pending, busy, imagesBusy, imagesPending]);

  function showError(code: MutationError) {
    const destination = admissionRedirect(code);
    if (destination) router.replace(destination);
    else setError(code);
  }

  function accept(detail: ProductDetail) {
    setPending(undefined);
    setConflict(false);
    setLatest(undefined);
    setError(undefined);
    form.reset(productFormValues(detail));
    if (!product) {
      created.current = true;
      setSaved(true);
      router.replace("/products/" + detail.id + "/edit#product-images");
    }
    else {
      setCurrent(detail);
      setSaved(true);
      router.refresh();
    }
  }

  async function loadLatest(attempt?: Save) {
    if (!current) return;
    const result = await readLatest(current.id);
    if (!result.ok) { showError(result.code); return; }
    if (attempt && matchesInput(result.product, attempt.input)) { accept(result.product); return; }
    if (!attempt || result.product.revision !== attempt.revision) {
      setPending(undefined);
      setConflict(true);
      setLatest(result.product);
    }
  }

  async function save(attempt: Save) {
    if (lock.current || created.current || imagesBusy || imagesPending) return;
    lock.current = true;
    setBusy(true);
    setSaved(false);
    setError(undefined);
    try {
      const result = await productRequest(attempt.request);
      if (result.ok) { accept(result.product); return; }
      showError(result.code);
      if (result.uncertain || result.code === "REQUEST_IN_PROGRESS" ||
          (result.code === "RATE_LIMITED" && Boolean(pending))) {
        setPending(attempt);
        if (current) await loadLatest(attempt);
      } else {
        setPending(undefined);
        if (result.code === "PRODUCT_VERSION_CONFLICT" || result.code === "PRODUCT_NOT_EDITABLE") {
          setConflict(true);
          await loadLatest();
        }
      }
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function submit(input: ProductInput) {
    if (pending || conflict || current?.status === "archived") return;
    const request: ProductAttempt = current
      ? { path: "/api/products/" + current.id, method: "PUT", body: { product: input, expected_revision: current.revision } }
      : { path: "/api/products", method: "POST", body: input, key: crypto.randomUUID() };
    return save({ request, input, revision: current?.revision });
  }

  const draftValues = latest ? form.getValues() : undefined;
  const latestValues = latest ? productFormValues(latest) : undefined;
  function valueLabel(key: keyof ProductFormValues, value: string | readonly string[] | undefined) {
    if (value === undefined) return t("notSpecified");
    const vocabulary = vocabularies[key];
    function label(entry: string) {
      return vocabulary === "units" ? t("units." + entry) : vocabulary === "sellingUnits" ? t("sellingUnits." + entry) : vocabulary ? products(vocabulary + "." + entry) : entry;
    }
    return (typeof value === "string" ? value && label(value) : value.map(label).join(", ")) || t("notSpecified");
  }

  const leavingCreatedDraft = !product && saved;
  const editorSections = [
    ["product-essentials", t("essentials")], ["product-craft-details", products("craftDetails")],
    ["product-measurements", products("measurements")], ["product-commercial", products("commercial")],
    ["product-production", products("production")], ["product-form-actions", t("actions")],
    ...(current ? [["product-images", t("images")]] : []),
  ];
  const sectionLinks = <ul>
    {editorSections.map(([id, label]) => <li key={id}>
      <a href={"#" + id} aria-current={activeSection === id ? "location" : undefined}
        onClick={(event) => {
          const jumpMenu = event.currentTarget.closest("details");
          if (jumpMenu) jumpMenu.open = false;
          setActiveSection(id);
          document.getElementById(id)?.focus({ preventScroll: true });
        }}
        className="block min-h-11 rounded-e-sm border-s-2 border-transparent py-2.5 ps-3 pe-2 text-sm/relaxed font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=location]:border-primary aria-[current=location]:bg-secondary aria-[current=location]:text-secondary-foreground">{label}</a>
    </li>)}
  </ul>;
  return <div className="@container min-w-0 max-w-6xl">
    <div className="grid min-w-0 items-start gap-3 @4xl:grid-cols-[11.25rem_minmax(0,1fr)] @4xl:gap-x-6">
    <details className="atelier-editor-jump workspace-panel atelier-editor-panel group @4xl:hidden">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
        {t("sections")}<ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <nav aria-label={t("sections")} className="border-t p-1.5">{sectionLinks}</nav>
    </details>
    <nav aria-label={t("sections")} className="workspace-panel atelier-editor-panel sticky top-6 hidden p-1.5 @4xl:block">
      {sectionLinks}
    </nav>
    <div className="min-w-0 space-y-8">
    <FormProvider {...form}>
      <form noValidate onSubmit={event => void form.handleSubmit(submit, errors => {
        for (const field of Object.keys(errors)) {
          const element = document.getElementById("product-" + field) ?? document.querySelector('[name="' + field + '"]');
          if (element instanceof HTMLElement && element.getAttribute("type") !== "hidden") {
            element.focus();
            return;
          }
        }
        document.getElementById("product-essentials")?.focus();
      })(event)} className="workspace-panel atelier-editor-panel space-y-5 p-4 sm:p-6" aria-busy={busy}>
        <fieldset disabled={busy || Boolean(pending) || imagesBusy || imagesPending || leavingCreatedDraft || current?.status === "archived"} className="min-w-0">
          <ProductFormFields primaryCrafts={primaryCrafts} originalCategory={product?.category} />
        </fieldset>
        <div ref={feedback} tabIndex={-1} className="atelier-editor-feedback space-y-3 empty:hidden">
        {error && <p role="alert" className="rounded-e-md border-s-2 border-destructive bg-destructive-soft p-3 text-sm/relaxed text-destructive">{t("errors." + error)}</p>}
        {saved && <p role="status" className="rounded-e-md border-s-2 border-success bg-success-soft p-3 text-sm/relaxed text-success">{t("saved")}</p>}
        {busy && <p role="status" className="text-sm text-muted-foreground">{t("pending")}</p>}
        {pending && <div className="space-y-3 border-s-2 border-accent bg-card p-4">
          <p className="text-sm">{t(current ? "uncertainEdit" : "uncertainCreate")}</p>
          <Button type="button" variant="outline" disabled={busy} className={actionClass} onClick={() => void save(pending)}>{t("retrySame")}</Button>
        </div>}
        {conflict && <section className="space-y-3 border-s-2 border-accent bg-card p-4">
          <h2 className="font-semibold">{t("conflictTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t(latest?.status === "archived" ? "conflictArchived" : "conflictHelp")}</p>
          {latest && draftValues && latestValues ? <>
            <div className="space-y-2">
              {(Object.keys(fieldLabels) as (keyof ProductFormValues)[]).filter((key) => String(draftValues[key]) !== String(latestValues[key])).map((key) => {
                const label = fieldLabels[key];
                return <dl key={key} className="grid min-w-0 gap-1 border-t pt-2 text-sm sm:grid-cols-3">
                  <dt className="font-medium">{label.startsWith("Products.") ? products(label.slice(9)) : t(label)}</dt>
                  <dd className="wrap-anywhere"><span className="text-muted-foreground">{t("latestValue")} </span>{valueLabel(key, latestValues[key])}</dd>
                  <dd className="wrap-anywhere"><span className="text-muted-foreground">{t("draftValue")} </span>{valueLabel(key, draftValues[key])}</dd>
                </dl>;
              })}
            </div>
            {latest.status !== "archived" && <Button type="button" variant="outline" className={actionClass}
              onClick={() => { setCurrent(latest); setLatest(undefined); setConflict(false); setError(undefined); }}>{t("keepDraft")}</Button>}
          </> : <Button type="button" variant="outline" disabled={busy} className={actionClass} onClick={() => {
            if (lock.current) return;
            lock.current = true; setBusy(true);
            void loadLatest().finally(() => { lock.current = false; setBusy(false); });
          }}>{t("refresh")}</Button>}
        </section>}
        </div>
        <div id="product-form-actions" tabIndex={-1} className="flex scroll-mt-6 flex-wrap justify-end gap-2 border-t pt-4 focus-visible:outline-2 focus-visible:outline-ring">
          <Button type="submit" className={actionClass} disabled={busy || Boolean(pending) || imagesBusy || imagesPending || leavingCreatedDraft || conflict || current?.status === "archived"}>
            {t(current ? "save" : "saveDraft")}
          </Button>
          <Button variant="outline" type="button" className={actionClass} disabled={busy || imagesBusy || leavingCreatedDraft}
            onClick={() => { if (isDirty || pending || imagesPending) setDiscard(true); else router.push(cancelHref); }}>{returnLabel ?? t("cancel")}</Button>
        </div>
      </form>
    </FormProvider>
    <ProductConfirm open={discard} onClose={() => setDiscard(false)} onConfirm={() => router.push(cancelHref)}
      title={t("discardTitle")} description={t("discardHelp")} label={t("discard")} destructive />
    {current && <ProductImageEditor product={current} update={setCurrent} onBusyChange={setImagesBusy} onPendingChange={setImagesPending}
      blocked={isDirty || busy || conflict || Boolean(pending) || current.status === "archived"} />}
    </div>
    </div>
  </div>;
}
