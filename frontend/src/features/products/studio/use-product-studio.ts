"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { resolveLocale } from "@/i18n/locales";
import { readLatest } from "../product-change-client";
import type { ProductDetail } from "../product-contract";
import { studioClient } from "./studio-client";
import {
  reviewRequestSchema, studioErrorCode, type Analysis, type AnalysisRequest, type ConfirmationRequest, type Decisions,
  type EmbeddingStatus, type StudioError, type AnalysisConfiguration,
} from "./studio-contract";
import { analysisEligibility, embeddingEligibility, isCurrentReview, matchesRecovery, mergeReview, requiresRefresh, sameReview } from "./studio-workflow";

type Operation = "analyze" | "read" | "review" | "confirm" | "embed" | "embeddingStatus";
type Attempt<T> = { body: T; key: string };

export function useProductStudio(initial: {
  product: ProductDetail; analysis: Analysis | null; embeddings: EmbeddingStatus | null; analysisId?: string; issue?: StudioError;
  recoveryPending?: boolean;
  processing?: AnalysisConfiguration;
}) {
  const processing = initial.processing ?? { enabled: true, notice_version: "local-hybrid-v1", external: false };
  const [externalAccepted, setExternalAccepted] = useState(false);
  const locale = resolveLocale(useLocale());
  const [updatedProduct, setProduct] = useState(initial.product);
  const product = initial.product.revision > updatedProduct.revision ? initial.product : updatedProduct;
  const [analysis, setAnalysis] = useState(initial.analysis);
  const [selectedId, setSelectedId] = useState(product.images.find((image) => image.id === initial.analysis?.image_id)?.id ?? product.images[0]?.id);
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [draft, setDraft] = useState<Decisions>(initial.analysis?.review_decisions ?? {});
  const [embeddings, setEmbeddings] = useState(initial.embeddings);
  const [issue, setIssue] = useState<StudioError | null>(initial.issue ?? null);
  const [embeddingIssue, setEmbeddingIssue] = useState<StudioError | null>(null);
  const [needsProduct, setNeedsProduct] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [notice, setNotice] = useState<"reviewSaved" | "reviewRecovered" | "confirmed" | null>(null);
  const [pending, setPending] = useState<Operation | null>(null);
  const [attempt, setAttempt] = useState<Attempt<AnalysisRequest> | null>(null);
  const [confirmation, setConfirmation] = useState<Attempt<ConfirmationRequest> | null>(null);
  const [knownId, setKnownId] = useState(initial.analysis?.id ?? initial.analysisId);
  const [recoveryPending, setRecoveryPending] = useState(Boolean(initial.recoveryPending));
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const selected = product.images.find((image) => image.id === selectedId);
  const currentAnalysis = analysis?.image_id === selectedId || analysis?.stale_reason === "image_not_ready" ? analysis : null;
  const readPending = !analysis && Boolean(knownId || recoveryPending);
  const dirty = Boolean(analysis && !sameReview(analysis.review_decisions, draft));
  const validReview = reviewRequestSchema.safeParse({
    expected_review_revision: analysis?.review_revision ?? 0, decisions: draft,
  }).success;
  const eligibility = analysisEligibility(product, selectedId, Boolean(selectedId && failedPhotos.includes(selectedId)));
  // Embeddings belong to the confirmed source, even when the artisan previews another image.
  const embeddingBlock = embeddingEligibility(product, analysis, embeddings);

  function updateAddress(id?: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("analysis", id);
    else url.searchParams.delete("analysis");
    window.history.replaceState(null, "", url);
  }

  function identify(id?: string) {
    setKnownId(id);
    updateAddress(id);
  }

  function report(failure: StudioError) {
    setIssue(failure);
    if (requiresRefresh(failure)) setNeedsProduct(true);
  }

  function applyAnalysis(next: Analysis, decisions = next.review_decisions) {
    setAnalysis(next);
    setDraft(decisions);
    identify(next.id);
  }

  async function run(operation: Operation, action: (client: ReturnType<typeof studioClient>, signal: AbortSignal) => Promise<void>) {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setPending(operation);
    try {
      await action(studioClient(product.id, controller.signal), controller.signal);
    } finally {
      if (!controller.signal.aborted) setPending(null);
      running.current = null;
    }
  }

  function chooseImage(id: string) {
    if (running.current || attempt || confirmation || analysis?.state === "running" || readPending) return;
    setSelectedId(id);
    setExternalAccepted(false);
    if (!needsProduct && !needsReview) setIssue(null);
  }

  function analyze() {
    if (!attempt && (!processing.enabled || processing.external && !externalAccepted)) return;
    if (!attempt && (eligibility || !selected || needsProduct || currentAnalysis?.state === "running" ||
        currentAnalysis?.review_state === "current" || currentAnalysis?.review_state === "confirmed" ||
        (currentAnalysis?.failure && !currentAnalysis.allowed_actions.includes("retry")))) return;
    if (!attempt && needsReview) return;
    if (!attempt && readPending) return;
    const request = attempt ?? (selected && {
      key: crypto.randomUUID(),
      body: {
        image_id: selected.id, expected_revision: product.revision, locale,
        processing_notice_version: processing.notice_version ?? "unavailable", external_processing_accepted: processing.external && externalAccepted,
      },
    });
    if (!request) return;
    return run("analyze", async (client, signal) => {
      setNotice(null);
      setIssue(null);
      if (!attempt) {
        identify(undefined);
        setAnalysis(null);
        setDraft({});
      }
      const result = await client.analyze(request.body, request.key);
      if (signal.aborted) return;
      setAttempt(!result.ok && result.uncertain ? request : null);
      if (result.ok) {
        applyAnalysis(result.data);
      } else {
        report(result);
        const id = result.error.analysis_id;
        if (id) {
          identify(id);
          const saved = await client.analysis(id);
          if (!signal.aborted && saved.ok) applyAnalysis(saved.data);
        }
      }
    });
  }

  async function loadEmbeddings(client: ReturnType<typeof studioClient>, signal: AbortSignal) {
    const result = await client.embeddingStatus();
    if (signal.aborted) return result;
    if (result.ok) setEmbeddings(result.data);
    setEmbeddingIssue(result.ok ? null : result);
    return result;
  }

  function refreshEmbeddings() {
    return run("embeddingStatus", async (client, signal) => { await loadEmbeddings(client, signal); });
  }

  function refresh() {
    return run("read", async (client, signal) => {
      setNotice(null);
      const [latest, saved] = await Promise.all([
        readLatest(product.id, signal), knownId ? client.analysis(knownId) : client.recover(),
        loadEmbeddings(client, signal),
      ]);
      if (signal.aborted) return;
      if (!latest.ok) {
        report({ error: { code: studioErrorCode.safeParse(latest.code).data ?? "SERVICE_UNAVAILABLE" } });
        setNeedsProduct(true);
        return;
      }
      setProduct(latest.product);
      setNeedsProduct(false);
      setIssue(null);
      setFailedPhotos([]);
      setPhotoVersion((version) => version + 1);
      if (!latest.product.images.some((image) => image.id === selectedId)) setSelectedId(latest.product.images[0]?.id);
      if (saved.ok) {
        const next = "latest_analysis" in saved.data ? saved.data.latest_analysis : saved.data;
        if (!knownId && next && !matchesRecovery(next, latest.product)) {
          setRecoveryPending(true);
          report({ error: { code: "ANALYSIS_STALE" } });
          return;
        }
        setRecoveryPending(false);
        setNeedsReview(false);
        if (next) {
          const decisions = analysis && next.review_state === "current"
            ? mergeReview(analysis.review_decisions, draft, next.review_decisions) : next.review_decisions;
          applyAnalysis(next, decisions);
          if (!analysis && latest.product.images.some((image) => image.id === next.image_id)) setSelectedId(next.image_id);
          if (needsReview && next.review_state === "current") setNotice("reviewRecovered");
        }
      } else if (saved.error.code === "RESOURCE_NOT_FOUND") {
        identify(undefined);
        setRecoveryPending(false);
        setAnalysis(null);
        setDraft({});
        setNeedsReview(false);
        setIssue(saved);
      } else {
        if (!knownId) setRecoveryPending(true);
        setIssue(saved);
      }
    });
  }

  function saveReview() {
    if (!currentAnalysis || !isCurrentReview(currentAnalysis, product) || !validReview || needsProduct || needsReview || !dirty ||
        !currentAnalysis.allowed_actions.includes("review")) return;
    return run("review", async (client, signal) => {
      setIssue(null);
      setNotice(null);
      const result = await client.review(currentAnalysis.id, currentAnalysis.review_revision, draft);
      if (signal.aborted) return;
      if (result.ok) {
        applyAnalysis(result.data);
        setNotice("reviewSaved");
      } else {
        report(result);
        setNeedsReview(Boolean(result.uncertain) || result.error.code === "REVIEW_VERSION_CONFLICT" ||
          result.error.code === "ANALYSIS_NOT_REVIEWABLE");
      }
    });
  }

  function confirm() {
    if (!currentAnalysis || (!confirmation && (!isCurrentReview(currentAnalysis, product) || dirty || needsProduct || needsReview ||
        !currentAnalysis.allowed_actions.includes("confirm")))) return;
    const request = confirmation ?? {
      key: crypto.randomUUID(),
      body: { expected_revision: product.revision, expected_review_revision: currentAnalysis.review_revision },
    };
    return run("confirm", async (client, signal) => {
      setIssue(null);
      setNotice(null);
      const result = await client.confirm(currentAnalysis.id, request.body, request.key);
      if (signal.aborted) return;
      setConfirmation(!result.ok && result.uncertain ? request : null);
      if (!result.ok) {
        report(result);
        setNeedsReview(result.error.code === "REVIEW_VERSION_CONFLICT" || result.error.code === "ANALYSIS_NOT_REVIEWABLE");
        return;
      }
      setProduct(result.data.product);
      applyAnalysis(result.data.analysis);
      setNotice("confirmed");
      await loadEmbeddings(client, signal);
    });
  }

  function embed() {
    if (!analysis || embeddingBlock || needsProduct) return;
    return run("embed", async (client, signal) => {
      setEmbeddingIssue(null);
      const result = await client.embed(analysis.id, product.revision);
      if (signal.aborted) return;
      const latest = await loadEmbeddings(client, signal);
      if (signal.aborted || result.ok || (result.uncertain && latest.ok && latest.data.embeddings?.analysis_id === analysis.id &&
        latest.data.product_revision === product.revision)) return;
      setEmbeddingIssue(result);
      if (requiresRefresh(result)) report(result);
    });
  }

  return {
    processing, externalAccepted, setExternalAccepted,
    product, analysis: currentAnalysis, selected, draft, setDraft, embeddings, issue, embeddingIssue, notice, pending,
    eligibility, embeddingBlock, needsProduct, needsReview, photoVersion, readPending, dirty, validReview,
    recoverAnalysis: Boolean(attempt), recoverConfirmation: Boolean(confirmation),
    maskedStatus: !embeddings || embeddings.product_revision !== product.revision,
    photoUnavailable: (id: string) => setFailedPhotos((ids) => ids.includes(id) ? ids : [...ids, id]),
    chooseImage, analyze, refresh, saveReview, confirm, embed, refreshEmbeddings,
  };
}

export type StudioState = ReturnType<typeof useProductStudio>;
