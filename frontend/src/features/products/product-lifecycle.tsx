"use client";

import { Archive, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { admissionRedirect, productRequest, readLatest } from "./product-change-client";
import type { ProductDetail } from "./product-contract";
import { ProductConfirm } from "./product-confirm";
import { productLifecycleActions, type MutationError } from "./product-edit-contract";

export function ProductLifecycle({ product, editorHref = `/products/${product.id}/edit` }: { product: ProductDetail; editorHref?: string }) {
  const t = useTranslations("ProductEditor");
  const router = useRouter();
  const lock = useRef(false);
  const [current, setCurrent] = useState(product);
  const [target, setTarget] = useState<ProductDetail["status"]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MutationError>();
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [saved, setSaved] = useState(false);
  const [unpublished, setUnpublished] = useState(false);
  const actionClass = "min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";

  async function run(status?: ProductDetail["status"]) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    setUnpublished(false);
    try {
      const result = status ? await productRequest({
        method: "PUT", path: "/api/products/" + current.id + "/status",
        body: { status, expected_revision: current.revision },
      }) : await readLatest(current.id);
      if (result.ok) {
        setCurrent(result.product);
        setNeedsRefresh(false);
        setSaved(Boolean(status));
        setUnpublished(Boolean(result.unpublished));
        router.refresh();
        return;
      }
      const redirect = admissionRedirect(result.code);
      if (redirect) { router.replace(redirect); return; }
      setError(result.code);
      if (result.uncertain || result.code === "PRODUCT_VERSION_CONFLICT" || result.code === "PRODUCT_NOT_EDITABLE" ||
          result.code === "INVALID_PRODUCT_TRANSITION") setNeedsRefresh(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2" aria-busy={busy}>
      {current.status !== "archived" && !needsRefresh && !busy &&
        <Link href={editorHref} prefetch={false} className={buttonVariants({ className: actionClass })}>
          <Pencil aria-hidden="true" />{t("edit")}
        </Link>}
      {!needsRefresh && productLifecycleActions(current.status).map((status) =>
        <Button key={status} type="button" variant={status === "archived" ? "ghost" : status === "draft" ? "default" : "outline"}
          className={status === "archived" ? actionClass + " text-destructive hover:bg-destructive-soft hover:text-destructive" : actionClass}
          disabled={busy} onClick={() => setTarget(status)}>
          {status === "archived" && <Archive aria-hidden="true" />}{t("lifecycle." + status)}
        </Button>)}
      {needsRefresh && <Button variant="outline" className={actionClass} disabled={busy} onClick={() => void run()}>{t("refresh")}</Button>}
    </div>
    {busy && <p role="status" className="text-sm text-muted-foreground">{t("pending")}</p>}
    {saved && <p role="status" className="text-sm text-muted-foreground">{t("statusSaved")}{unpublished && " " + t("showcaseWithdrawn")}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{t("errors." + error)}</p>}
    <ProductConfirm open={Boolean(target)} onClose={() => setTarget(undefined)} onConfirm={() => { if (target) void run(target); }}
      title={target ? t("lifecycle." + target) : ""} description={target ? t("lifecycleHelp." + target) + (target === "archived" ? " " + t("showcaseWithdrawal") : "") : ""}
      label={target ? t("lifecycle." + target) : ""} destructive={target === "archived"} />
  </div>;
}
