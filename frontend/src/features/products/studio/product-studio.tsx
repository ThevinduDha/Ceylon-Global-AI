"use client";

import { ArrowLeft, Check, CircleAlert, Images, ScanLine } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { productJourney } from "@/features/workspace/product-journey";
import { ProductConfirm } from "../product-confirm";
import { ProductStatus } from "../product-list";
import { ProductGallery } from "../product-media";
import type { ProductDetail } from "../product-contract";
import type { Analysis, EmbeddingStatus, StudioError } from "./studio-contract";
import { ConfirmationSummary, QualityFeedback, ReviewFields } from "./studio-review";
import { isCurrentReview, studioErrorMessage } from "./studio-workflow";
import { useProductStudio, type StudioState } from "./use-product-studio";
import "@/features/workspace/intelligence.css";

const action = "h-auto min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";
const link = "inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-sm text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

function Issue({ issue }: { issue: StudioError }) {
  const t = useTranslations("ProductStudio");
  const destinations = {
    AUTH_REQUIRED: ["/login", "signIn"], PROFILE_REQUIRED: ["/account", "account"],
    ONBOARDING_REQUIRED: ["/onboarding", "onboarding"],
  } as const;
  const destination = destinations[issue.error.code as keyof typeof destinations];
  return <div role="alert" className="flex items-start gap-2.5 border-s-2 border-destructive bg-destructive-soft px-3.5 py-3 text-sm/relaxed text-destructive">
    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <div className="min-w-0">
      <p>{t("errors." + studioErrorMessage(issue))}</p>
      {destination && <Link href={destination[0]} className={link + " text-destructive"}>{t(destination[1])}</Link>}
    </div>
  </div>;
}

function JobStatus({ studio }: { studio: StudioState }) {
  const t = useTranslations("ProductStudio");
  const operation = studio.pending;
  return <div role="status" aria-atomic="true">
    {operation && <div className="flex items-start gap-3 border-s-2 border-primary bg-secondary px-4 py-3 text-sm/relaxed text-secondary-foreground">
      <span className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-current border-e-transparent motion-safe:animate-spin" aria-hidden="true" />
      {t("pending." + operation)}
    </div>}
    {!operation && studio.notice && <p className="flex items-start gap-2 border-s-2 border-success bg-success-soft px-4 py-3 text-sm/relaxed text-success">
      <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t(studio.notice)}
    </p>}
  </div>;
}

function Intelligence({ studio }: { studio: StudioState }) {
  const t = useTranslations("ProductStudio");
  const status = studio.pending === "embed" ? "generating" : studio.maskedStatus ? "unavailable" : studio.embeddings?.status ?? "unavailable";
  return <section aria-labelledby="studio-intelligence" className="workspace-panel intelligence-panel space-y-4 p-4 sm:p-5">
    <div className="space-y-1.5">
      <h2 id="studio-intelligence" className="atelier-display text-2xl/tight font-semibold">{t("intelligenceTitle")}</h2>
      <p className="text-sm/relaxed text-muted-foreground">{t("intelligenceHelp")}</p>
    </div>
    <p aria-live="polite" className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
      <span className="text-muted-foreground">{t("embeddingStatus")}</span>
      <span className={status === "current" ? "rounded-sm bg-success-soft px-2 py-1 font-medium text-success" :
        status === "stale" ? "rounded-sm bg-warning-soft px-2 py-1 font-medium text-warning" :
        "rounded-sm bg-muted px-2 py-1 font-medium"}>{t("embeddingStates." + status)}</span>
    </p>
    {studio.embeddingIssue && <Issue issue={studio.embeddingIssue} />}
    {studio.embeddingBlock && status !== "current" && <p className="text-sm/relaxed text-muted-foreground">{t(studio.embeddingBlock)}</p>}
    <div className="flex flex-wrap gap-2">
      {!studio.embeddingBlock && <Button type="button" variant="outline" className={action}
        disabled={Boolean(studio.pending || studio.needsProduct || studio.recoverAnalysis || studio.recoverConfirmation)}
        onClick={studio.embed}>{t(status === "missing" ? "generate" : "refreshEmbeddings")}</Button>}
      {(studio.maskedStatus || studio.embeddingIssue) && <Button type="button" variant="outline" className={action}
        disabled={Boolean(studio.pending)} onClick={studio.embeddingBlock === "errors.productChanged" ? studio.refresh : studio.refreshEmbeddings}>
        {t(studio.embeddingBlock === "errors.productChanged" ? "refreshProduct" : "checkEmbeddingStatus")}
      </Button>}
    </div>
  </section>;
}

export function ProductStudio({ product, analysis, embeddings, analysisId, issue, recoveryPending, destination, readinessLabel, processing }: {
  product: ProductDetail; analysis: Analysis | null; embeddings: EmbeddingStatus | null; analysisId?: string; issue?: StudioError;
  recoveryPending?: boolean; destination?: string; readinessLabel?: string;
  processing?: import("./studio-contract").AnalysisConfiguration;
}) {
  const t = useTranslations("ProductStudio");
  const products = useTranslations("Products");
  const editor = useTranslations("ProductEditor");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const studio = useProductStudio({ product, analysis, embeddings, analysisId, issue, recoveryPending, processing });
  const detail = studio.product;
  const result = studio.analysis;
  const canReview = result && isCurrentReview(result, detail);
  const selectedIndex = detail.images.findIndex((image) => image.id === studio.selected?.id);
  const locked = Boolean(studio.pending || studio.recoverAnalysis || studio.recoverConfirmation);
  const needsStatus = result?.state === "running" || studio.readPending ||
    (!result && studio.issue?.error.code === "REQUEST_IN_PROGRESS");
  const canStart = !result || result.review_state === "stale" || result.allowed_actions.includes("retry");
  const journey = productJourney(detail.id, destination);
  const manageImages = journey.editor + "#product-images";

  return <>
    <header className="workspace-heading intelligence-heading space-y-2">
      <Link href={journey.detail} prefetch={false} className={link}>
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />{t("backToProduct")}
      </Link>
      {readinessLabel && detail.status !== "archived" && <Link href={journey.readiness} prefetch={false} className={`${link} ms-4`}>{readinessLabel}</Link>}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-medium" dir="auto">{detail.name}</span>
          <ProductStatus status={detail.status} />
          <span className="text-xs text-muted-foreground">{t("revision", { revision: number.format(detail.revision) })}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="intelligence-heading-icon"><ScanLine size={19} aria-hidden="true" /></span>
          <h1 className="workspace-title min-w-0">{t("title")}</h1>
        </div>
      </div>
      <nav aria-label={t("title")} className="mt-3 flex flex-wrap gap-2">
        <a href="#studio-photo" className={buttonVariants({ variant: "outline", className: "intelligence-header-action" })}>{t("photoTitle")}</a>
        <a href="#studio-analysis" className={buttonVariants({ variant: "outline", className: "intelligence-header-action" })}>{t("analysisTitle")}</a>
        {result?.suggestions && <a href="#studio-review" className={buttonVariants({ variant: "outline", className: "intelligence-header-action" })}>{t("reviewTitle")}</a>}
      </nav>
    </header>
    <div className="@container">
      <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(0,9fr)_minmax(0,13fr)] @3xl:gap-6">
        <section aria-labelledby="studio-photo" className="workspace-panel intelligence-panel intelligence-context space-y-4 p-4 @3xl:sticky @3xl:top-20 sm:p-5">
          <div className="space-y-1.5">
            <h2 id="studio-photo" className="atelier-display text-2xl/tight font-semibold">{t("photoTitle")}</h2>
            <p className="text-sm/relaxed text-muted-foreground">{t(studio.selected ? "photoHelp" : "photoEmptyHelp")}</p>
          </div>
          <ProductGallery key={studio.photoVersion} productId={detail.id} images={detail.images}
            labels={{
              gallery: products("gallery"), unavailable: products("imageUnavailable"),
              photos: detail.images.map((photo) => products("photo", { name: detail.name, number: photo.position + 1 })),
              choices: detail.images.map((photo) => t("selectPhoto", { number: photo.position + 1 })),
              positions: detail.images.map((photo) => t("selectedPhoto", { number: photo.position + 1, total: detail.images.length })),
            }}
            selection={{ index: selectedIndex, change: (index) => studio.chooseImage(detail.images[index].id),
              disabled: locked || needsStatus, unavailable: studio.photoUnavailable }}
            footer={<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {detail.images.length === 1 && <p className="text-xs text-muted-foreground">{t("selectedPhoto", { number: 1, total: 1 })}</p>}
              {detail.status !== "archived" && <Link href={manageImages} className={buttonVariants({ variant: "outline", className: action })}>
                <Images aria-hidden="true" />{editor("manageImages")}
              </Link>}
            </div>} />
        </section>
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="studio-analysis" className="workspace-panel intelligence-panel space-y-4 p-4 sm:p-5">
            <div className="space-y-2 border-s-2 border-accent ps-4">
              <h2 id="studio-analysis" className="atelier-display text-2xl/tight font-semibold">{t("analysisTitle")}</h2>
              <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t(studio.processing.external ? "externalDisclosure" : "disclosure")}</p>
              <details className="workflow-disclosure">
                <summary>{t("analysisNotes")}</summary>
                <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("limits")}</p>
              </details>
            </div>
            {!studio.processing.enabled && <p className="text-sm text-muted-foreground">{t("providerUnavailable")}</p>}
            {studio.processing.external && <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
              <input type="checkbox" checked={studio.externalAccepted} disabled={locked} className="mt-1 size-4 shrink-0"
                onChange={event => studio.setExternalAccepted(event.target.checked)} />
              {t("externalConsent")}
            </label>}
            <JobStatus studio={studio} />
            {studio.issue && <Issue issue={studio.issue} />}
            {!studio.issue && result?.failure && <Issue issue={{ error: { code: result.failure.code } }} />}
            {result?.stale_reason && <p role="status" className="border-s-2 border-warning bg-warning-soft px-4 py-3 text-sm/relaxed text-warning">
              {t("stale." + result.stale_reason)}
            </p>}
            {studio.eligibility && <p className="text-sm/relaxed text-muted-foreground">{t(studio.eligibility)}</p>}
            {result?.state === "running" && !studio.pending && <p role="status" className="text-sm/relaxed text-muted-foreground">{t("analysisRunning")}</p>}
            <div className="flex flex-wrap gap-2">
              {(canStart && !needsStatus || studio.recoverAnalysis) && <Button type="button" className={action}
                disabled={Boolean(studio.pending || !studio.recoverAnalysis && (!studio.processing.enabled || studio.processing.external && !studio.externalAccepted || studio.eligibility || studio.needsProduct || studio.needsReview || studio.recoverConfirmation))}
                onClick={studio.analyze}><ScanLine aria-hidden="true" />
                {t(studio.recoverAnalysis ? "recoverAnalysis" : result?.failure ? "retryAnalysis" : "analyzePhoto")}
              </Button>}
              {(needsStatus || studio.needsProduct || studio.needsReview || studio.eligibility === "photoUnavailable") &&
                <Button type="button" variant="outline" className={action} disabled={locked}
                  onClick={studio.refresh}>{t(needsStatus ? "checkAnalysis" : studio.needsReview ? "reloadReview" : "refreshProduct")}</Button>}
              {studio.issue?.error.code === "PROCESSING_NOTICE_CHANGED" && <Button type="button" variant="outline"
                className={action} onClick={() => window.location.reload()}>{t("reloadStudio")}</Button>}
              {studio.recoverConfirmation && <Button type="button" variant="outline" className={action} disabled={Boolean(studio.pending)}
                onClick={studio.confirm}>{t("recoverConfirmation")}</Button>}
              {detail.status !== "archived" && (studio.issue || result?.failure || studio.eligibility === "errors.outsidePilot") &&
                <Link href={journey.editor} prefetch={false} className={buttonVariants({ variant: "ghost", className: action })}>
                  {t("editManually")}
                </Link>}
            </div>
          </section>
          {result?.suggestions && <section aria-labelledby="studio-review" className="space-y-4 rounded-lg border bg-card p-4 sm:p-5">
            <div className="space-y-1.5">
              <h2 id="studio-review" className="atelier-display text-2xl/tight font-semibold">{t("reviewTitle")}</h2>
              <p className="text-sm/relaxed text-muted-foreground">{t(result.confirmed_at ? "confirmedReview" : "reviewHelp")}</p>
            </div>
            <QualityFeedback analysis={result} />
            <ReviewFields analysis={result} product={detail} draft={studio.draft} change={studio.setDraft}
              editable={Boolean(canReview && result.allowed_actions.includes("review"))}
              busy={locked} valid={studio.validReview && !studio.needsProduct && !studio.needsReview} dirty={studio.dirty}
              save={studio.saveReview} />
            {canReview && result.allowed_actions.includes("confirm") && <ConfirmationSummary product={detail} analysis={result}
              dirty={studio.dirty} disabled={locked || studio.needsProduct || studio.needsReview} open={() => setConfirmationOpen(true)} />}
            {result.confirmed_revision !== null && <p className="text-sm font-medium text-success">
              {t("confirmedRevision", { revision: number.format(result.confirmed_revision) })}
            </p>}
          </section>}
          <Intelligence studio={studio} />
        </div>
      </div>
    </div>
    <ProductConfirm open={confirmationOpen} onClose={() => setConfirmationOpen(false)} onConfirm={studio.confirm}
      title={t("openConfirm")} description={t("confirmDialog")} label={t("applyConfirmation")} />
  </>;
}
