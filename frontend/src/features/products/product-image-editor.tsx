"use client";

import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { admissionRedirect, productRequest, readLatest, type ProductAttempt } from "./product-change-client";
import { ProductConfirm } from "./product-confirm";
import { productImageHref, type ProductDetail, type ProductImage } from "./product-contract";
import { alternativeTextSchema, MAX_IMAGES, VERCEL_UPLOAD_LIMIT, type MutationError } from "./product-edit-contract";
import { checkImageFile, imageAccept } from "./product-image-file";
import { ProductPhoto } from "./product-media";

type MediaAttempt = {
  request: ProductAttempt; kind: "upload" | "replace" | "order" | "remove";
  confirmed?: (detail: ProductDetail) => boolean;
};
const actionClass = "min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";

export function moveProductImage(images: ProductImage[], from: number, to: number) {
  const next = [...images];
  const [image] = next.splice(from, 1);
  next.splice(to, 0, image);
  return next;
}

export function ProductImageEditor({ product, blocked, update, onBusyChange, onPendingChange }: {
  product: ProductDetail; blocked: boolean; update: (product: ProductDetail) => void;
  onBusyChange: (busy: boolean) => void; onPendingChange: (pending: boolean) => void;
}) {
  const t = useTranslations("ProductEditor");
  const products = useTranslations("Products");
  const router = useRouter();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [alt, setAlt] = useState("");
  const [replace, setReplace] = useState<ProductImage>();
  const [remove, setRemove] = useState<ProductImage>();
  const [localError, setLocalError] = useState<string>();
  const [error, setError] = useState<MutationError>();
  const [message, setMessage] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<MediaAttempt>();
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const validation = useRef<AbortController | undefined>(undefined);
  const section = useRef<HTMLHeadingElement>(null);
  const path = "/api/products/" + product.id + "/images";
  const disabled = blocked || busy || Boolean(pending) || needsRefresh;
  const hasCapacity = product.images.length < MAX_IMAGES;

  useEffect(() => {
    return () => validation.current?.abort();
  }, []);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (replace) picker.current?.focus();
  }, [replace]);

  function clearFile() {
    validation.current?.abort();
    setChecking(false);
    setFile(undefined);
    setPreview(undefined);
    setAlt("");
    setReplace(undefined);
    setLocalError(undefined);
    if (picker.current) picker.current.value = "";
  }

  async function choose(files: FileList | null) {
    if (disabled || (!hasCapacity && !replace) || !files?.length) return;
    validation.current?.abort();
    setFile(undefined);
    setPreview(undefined);
    setLocalError(undefined);
    setError(undefined);
    setMessage(undefined);
    if (files.length !== 1) { setChecking(false); setLocalError("singleFile"); return; }
    const next = files[0];
    const controller = new AbortController();
    validation.current = controller;
    setChecking(true);
    try {
      const issue = await checkImageFile(next, controller.signal);
      if (controller.signal.aborted) return;
      if (issue) setLocalError(issue);
      else { setFile(next); setPreview(URL.createObjectURL(next)); }
    } catch {
      if (!controller.signal.aborted) setLocalError("imageInvalid");
    } finally {
      if (!controller.signal.aborted) setChecking(false);
      if (picker.current) picker.current.value = "";
    }
  }

  function showError(code: MutationError) {
    const target = admissionRedirect(code);
    if (target) router.replace(target);
    else setError(code);
  }

  function accept(detail: ProductDetail, kind?: MediaAttempt["kind"]) {
    update(detail);
    setNeedsRefresh(false);
    setPending(undefined);
    onPendingChange(false);
    setError(undefined);
    if (kind) setMessage(kind + "Done");
    if (kind === "upload" || kind === "replace") clearFile();
  }

  async function refresh(attempt?: MediaAttempt) {
    const latest = await readLatest(product.id);
    if (!latest.ok) { showError(latest.code); return; }
    if (attempt?.confirmed?.(latest.product)) { accept(latest.product, attempt.kind); return; }
    clearFile();
    accept(latest.product);
    setMessage("imagesRefreshed");
  }

  async function perform(attempt?: MediaAttempt, recover = false) {
    if (lock.current || blocked) return;
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setMessage(undefined);
    setError(undefined);
    try {
      if (recover || !attempt) { await refresh(attempt); return; }
      const result = await productRequest(attempt.request);
      if (result.ok) {
        accept(result.product, attempt.kind);
        if (result.unpublished) setMessage("showcaseWithdrawn");
        return;
      }
      showError(result.code);
      if (attempt.request.key && (result.uncertain || result.code === "REQUEST_IN_PROGRESS" || (pending && result.code === "RATE_LIMITED"))) {
        setPending(attempt);
        onPendingChange(true);
      } else {
        setPending(undefined);
        if (result.uncertain || ["PRODUCT_VERSION_CONFLICT", "REQUEST_NO_LONGER_APPLICABLE", "PRODUCT_NOT_EDITABLE",
          "RESOURCE_NOT_FOUND", "IMAGE_LIMIT_REACHED", "IDEMPOTENCY_CONFLICT"].includes(result.code)) {
          setNeedsRefresh(true);
          onPendingChange(true);
          if (result.uncertain && attempt.confirmed) setPending(attempt);
        } else onPendingChange(false);
      }
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  function sendFile() {
    if (!file || disabled || (!hasCapacity && !replace)) return;
    const validated = alternativeTextSchema.safeParse(alt);
    if (!validated.success) { setLocalError("altLimit"); return; }
    const body = new FormData();
    body.set("file", file);
    body.set("expected_revision", String(product.revision));
    if (validated.data) body.set("alt_text", validated.data);
    void perform({ kind: replace ? "replace" : "upload", request: {
      path: replace ? path + "/" + replace.id : path, method: replace ? "PUT" : "POST", body, key: crypto.randomUUID(),
    } });
  }

  function order(from: number, to: number) {
    const images = moveProductImage(product.images, from, to).map(({ id, alt_text }) => ({ image_id: id, alt_text }));
    void perform({ kind: "order",
      request: { method: "PUT", path, body: { images, expected_revision: product.revision } },
      confirmed: (current) => current.images.length === images.length &&
        current.images.every(({ id, alt_text }, index) => images[index].image_id === id && images[index].alt_text === alt_text),
    });
  }

  return <section id="product-images" tabIndex={-1} aria-labelledby="image-editor-heading" aria-busy={busy}
    className="workspace-panel scroll-mt-6 space-y-5 p-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2">
      <div className="min-w-0">
        <h2 ref={section} tabIndex={-1} id="image-editor-heading" className="text-xl font-medium">{t("images")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("imageCount", { count: product.images.length, remaining: MAX_IMAGES - product.images.length })}</p>
      </div>
      <div className="flex max-w-full gap-1" aria-hidden="true">
        {Array.from({ length: MAX_IMAGES }, (_, index) =>
          <span key={index} className={index < product.images.length ? "h-1 w-3 bg-primary" : "h-1 w-3 bg-border"} />)}
      </div>
    </div>
    {blocked && <p className="text-sm text-muted-foreground">{t(product.status === "archived" ? "conflictArchived" : "imagesBlocked")}</p>}
    {product.images.length > 0 && <ul className="grid min-w-0 gap-x-4 gap-y-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,max(14rem,29%)),1fr))]">
      {product.images.map((image, index) => {
        const number = index + 1;
        return <li key={image.id} className="min-w-0 space-y-2 rounded-md border p-2.5">
          <ProductPhoto src={productImageHref(product.id, image.id)} alt={image.alt_text ?? products("photo", { name: product.name, number })}
            unavailable={products("imageUnavailable")} fit="contain" sizes="(min-width: 768px) 256px, 100vw" className="aspect-[4/3] rounded-md ring-1 ring-inset ring-border" />
          <p className="flex items-center gap-2 text-sm font-medium">
            {index === 0 && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
            {index === 0 ? t("primary") : t("imageNumber", { number })}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="outline" className="min-h-11 min-w-11 whitespace-normal" disabled={disabled || index === 0}
              aria-label={t("moveEarlier", { number })} onClick={() => order(index, index - 1)}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" variant="outline" className="min-h-11 min-w-11 whitespace-normal" disabled={disabled || index === product.images.length - 1}
              aria-label={t("moveLater", { number })} onClick={() => order(index, index + 1)}><ArrowDown aria-hidden="true" /></Button>
            {!!index && <Button type="button" variant="ghost" className={actionClass} disabled={disabled}
              aria-label={t("makePrimaryFor", { number })} onClick={() => order(index, 0)}><Star aria-hidden="true" />{t("makePrimary")}</Button>}
            <Button type="button" variant="outline" className={actionClass} disabled={disabled} aria-label={t("replaceFor", { number })}
              onClick={() => { clearFile(); setReplace(image); setAlt(image.alt_text ?? ""); }}>
              {t("replace")}
            </Button>
            <Button type="button" variant="ghost" className={actionClass + " text-destructive"} disabled={disabled} aria-label={t("removeFor", { number })}
              onClick={() => setRemove(image)}><Trash2 aria-hidden="true" />{t("remove")}</Button>
          </div>
        </li>;
      })}
    </ul>}
    {(hasCapacity || replace) && <div className="min-w-0 space-y-3 rounded-md border border-dashed border-input bg-card p-4 sm:p-5"
      onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? "none" : "copy"; }}
      onDrop={(event) => { event.preventDefault(); void choose(event.dataTransfer.files); }}>
      <label htmlFor="product-image-file" className="block text-sm font-semibold">
        <ImagePlus className="me-2 inline size-4 text-primary" aria-hidden="true" />
        {replace ? t("replacementTitle", { number: replace.position + 1 }) : t("choosePhoto")}
      </label>
      <p id="product-image-rules" className="max-w-prose text-sm/relaxed text-muted-foreground">{t(VERCEL_UPLOAD_LIMIT ? "uploadHelpVercel" : "uploadHelp")}</p>
      {replace && <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("showcaseWithdrawal")}</p>}
      <input id="product-image-file" ref={picker} type="file" accept={imageAccept} disabled={disabled}
        aria-describedby="product-image-rules" className="block min-h-11 w-full min-w-0 rounded-md text-sm file:me-2 file:min-h-11 file:max-w-full file:rounded-md file:border file:bg-background file:px-3 focus-visible:outline-2 focus-visible:outline-ring"
        onChange={(event) => void choose(event.target.files)} />
      {checking && <p role="status" className="text-sm text-muted-foreground">{t("checkingPhoto")}</p>}
      {file && preview && <div className="grid min-w-0 items-start gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <ProductPhoto key={preview} src={preview} alt={t("preview")} unavailable={products("imageUnavailable")} sizes="128px"
          className="aspect-square max-w-32 rounded-lg border" />
        <div className="min-w-0 space-y-2">
          <p className="text-sm wrap-anywhere">{file.name}</p>
          <label htmlFor="product-image-alt" className="block text-sm">{t("alt")}</label>
          <input id="product-image-alt" value={alt} onChange={(event) => setAlt(event.target.value)} disabled={disabled}
            aria-invalid={localError === "altLimit"} aria-describedby={localError === "altLimit" ? "product-image-validation" : undefined}
            className="min-h-11 w-full rounded-md border bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring" />
          <Button type="button" className={actionClass} disabled={disabled} onClick={sendFile}>{t(replace ? "replace" : "upload")}</Button>
        </div>
      </div>}
      {(file || replace) && <Button type="button" variant="outline" className={actionClass} disabled={disabled} onClick={clearFile}>{t("cancelSelection")}</Button>}
    </div>}
    {!hasCapacity && !replace && <p className="text-sm text-muted-foreground">{t("atLimit")}</p>}
    {busy && <p role="status" className="text-sm text-muted-foreground">{t("pending")}</p>}
    {message && <p role="status" className="text-sm text-muted-foreground">{t(message)}</p>}
    {localError && <p id="product-image-validation" role="alert" className="text-sm text-destructive">{t("validation." + localError)}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{t("errors." + error)}</p>}
    {(pending || needsRefresh) && <div className="flex flex-wrap items-center gap-2">
      {pending?.request.key && <Button variant="outline" className={actionClass} disabled={busy || blocked}
        onClick={() => void perform(pending)}>{t("retrySame")}</Button>}
      {needsRefresh && <Button variant="outline" className={actionClass} disabled={busy || blocked}
        onClick={() => void perform(pending, true)}>{t("refresh")}</Button>}
    </div>}
    <ProductConfirm open={Boolean(remove)} onClose={() => setRemove(undefined)} title={t("removeTitle")} description={t("removeHelp") + " " + t("showcaseWithdrawal")}
      label={t("remove")} destructive onConfirm={() => {
        if (!remove) return;
        void perform({ kind: "remove", request: { method: "DELETE", path: path + "/" + remove.id + "?expected_revision=" + product.revision },
          confirmed: (current) => current.images.every((image) => image.id !== remove.id) });
        section.current?.focus();
      }} />
  </section>;
}
