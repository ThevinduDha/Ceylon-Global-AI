"use client";

import { ArrowUpRight, Earth, Info, Send, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { ConsultationContext, consultantField, type ResponseLanguage } from "./context";
import { QUESTION_LIMIT, consultantQuery, questionIssue, questionLength, type ConsultantQuery } from "./contract";
import type { Target } from "./handoff";
import type { ProductContextResult } from "./product-context";
import { ConsultationResultPanel, type ResultMessages } from "./result";
import { useConsultation } from "./use-consultation";
import "@/features/workspace/intelligence.css";

export function ExportConsultantWorkspace({ initialContext, suggestedTarget = "", messages }: {
  initialContext: ProductContextResult; suggestedTarget?: Target; messages: ResultMessages;
}) {
  const t = useTranslations("ExportConsultant");
  const [context, setContext] = useState(initialContext);
  const [attached, setAttached] = useState(false);
  const [language, setLanguage] = useState<ResponseLanguage>("");
  const [target, setTarget] = useState<Target>("");
  const [question, setQuestion] = useState("");
  const [save, setSave] = useState(false);
  const [validated, setValidated] = useState(false);
  const [composing, setComposing] = useState(false);
  const composition = useRef(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const controls = useRef<HTMLElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const lastInput = useRef<ConsultantQuery | null>(null);
  const { result, run, clear, cancel } = useConsultation();
  const pending = result.kind === "pending";
  const saveStatus = "saveStatus" in result ? result.saveStatus : undefined;
  const suggestions = ["labelling", attached ? "product" : "reference", "safety"] as const;
  const blocked = context.kind === "ready" && result.kind === "error" &&
    (result.code === "PRODUCT_VERSION_CONFLICT" || result.code === "RESOURCE_NOT_FOUND");
  const contextInvalid = !attached && context.kind !== "none";
  const issue = composing ? undefined : questionIssue(question);
  const visibleIssue = issue && (validated || issue === "tooLong");
  const count = questionLength(question);

  useEffect(() => {
    if (result.kind === "initial" || result.kind === "pending") return;
    const focused = document.activeElement;
    if (focused === document.body || controls.current?.contains(focused)) resultHeading.current?.focus({ preventScroll: true });
  }, [result]);

  function applyContext(next: ProductContextResult) {
    clear();
    setAttached(next.kind === "ready");
    setContext(next);
  }

  function fill(value: string) {
    setQuestion(value);
    setValidated(false);
    composer.current?.focus();
  }

  function send(value: string) {
    if (composition.current || blocked || contextInvalid || pending) return;
    setValidated(true);
    const input = consultantQuery.safeParse({
      question: value,
      ...(language && { response_language: language }),
      ...(target && { target_jurisdiction: target }),
      ...(attached && context.kind === "ready" && { product_context: { product_id: context.product.id, expected_revision: context.product.revision } }),
    });
    if (!input.success) {
      composer.current?.focus();
      return;
    }
    lastInput.current = save ? { ...input.data, history_save_id: crypto.randomUUID() } : input.data;
    setSave(false);
    void run(lastInput.current);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(question);
  }

  return <div className="space-y-5 sm:space-y-6">
    <header className="workspace-heading intelligence-heading space-y-2">
      <div className="flex items-center gap-3">
        <span className="intelligence-heading-icon"><Earth size={20} aria-hidden="true" /></span>
        <h1 className="workspace-title min-w-0">{t("title")}</h1>
      </div>
      <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("intro")}</p>
      <p className="flex items-center gap-2 text-xs/relaxed font-medium text-primary"><Earth aria-hidden="true" className="size-4 shrink-0" />{t("scope")}</p>
      <Link prefetch={false} href="/export-consultant/history" className={buttonVariants({ variant: "outline", className: "intelligence-header-action min-h-11 whitespace-normal" })}>
        {t("history.title")}
      </Link>
    </header>
    <div className="flex items-start gap-3 rounded-md border-s-[3px] border-accent bg-secondary px-4 py-3 text-sm/relaxed text-secondary-foreground sm:px-5">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><p>{t("capability")}</p>
    </div>
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
        <section ref={controls} className="workspace-panel intelligence-panel p-4 sm:p-5" aria-labelledby="consultation-composer">
          <h2 id="consultation-composer" className="text-lg/snug font-semibold">{t("composer.title")}</h2>
          <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
            <label htmlFor="consultation-question" className="block text-sm font-semibold">{t("composer.label")}</label>
            <textarea id="consultation-question" ref={composer} value={question} onChange={(event) => setQuestion(event.target.value)}
              aria-describedby={"consultation-hint consultation-count" + (visibleIssue ? " consultation-validation" : "")}
              aria-invalid={Boolean(visibleIssue)} aria-required="true" autoComplete="off" rows={5}
              onCompositionStart={() => { composition.current = true; setComposing(true); }}
              onCompositionEnd={() => { composition.current = false; setComposing(false); }}
              dir="auto" placeholder={t("composer.placeholder")} className={consultantField + " block resize-y px-3 py-3 text-sm/relaxed"} />
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs/relaxed text-muted-foreground">
              <p id="consultation-hint">{t("composer.hint")}</p>
              <p id="consultation-count" className="tabular-nums">{t("composer.count", { count, limit: QUESTION_LIMIT })}</p>
            </div>
            {visibleIssue && <p id="consultation-validation" role="alert" className="text-sm font-medium text-destructive">{t(`composer.${issue}`)}</p>}
            {contextInvalid && <a href="#consultation-context" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">{t("context.chooseMode")}</a>}
            <div className="rounded-md border bg-muted/35 px-3 pb-3">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={save} disabled={pending} aria-describedby="consultation-save-hint"
                  onChange={(event) => setSave(event.target.checked)} className="size-4 shrink-0 accent-primary" />
                {t("history.save")}
              </label>
              <p id="consultation-save-hint" className="text-xs text-muted-foreground">{t("history.saveHint")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit" aria-disabled={pending || blocked || contextInvalid || composing} className="min-h-11 max-w-full whitespace-normal aria-disabled:opacity-55">
                <Send aria-hidden="true" />{t(pending ? "composer.submitting" : "composer.submit")}
              </Button>
              {pending && <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={cancel}>{t("composer.cancel")}</Button>}
            </div>
          </form>
        </section>
        <ConsultationResultPanel result={result} messages={messages} heading={resultHeading} review={() => composer.current?.focus()}
          reviewDestination={() => document.getElementById("consultation-target")?.focus()}
          retry={() => { if (!blocked && !contextInvalid && !pending && lastInput.current) void run(lastInput.current); }} />
        {saveStatus && <p role="status" className="text-sm text-muted-foreground">{t(`history.${saveStatus}`)}</p>}
      </div>
      <aside className="min-w-0 space-y-5">
        <ConsultationContext context={context} attached={attached} blocked={blocked} change={applyContext} locale={language} target={target} suggestedTarget={suggestedTarget}
          setLocale={(next) => { if (!blocked) clear(); setLanguage(next); }}
          setTarget={(next) => { if (!blocked) clear(); setTarget(next); }} />
        {attached && context.kind === "ready" && !blocked && <Link prefetch={false}
          href={`/products/${context.product.id}/export-readiness${target ? `?destination=${target}` : ""}`}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
          {t("context.readiness")} <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>}
        <section aria-labelledby="consultation-suggestions" className="workspace-panel p-4 sm:p-5">
          <h2 id="consultation-suggestions" className="text-lg/snug font-semibold">{t("suggestions.title")}</h2>
          <ul className="mt-3 divide-y">
            {suggestions.map((key) => <li key={key}><button type="button" onClick={() => fill(t(`suggestions.${key}`))}
              className="motion-control flex min-h-11 w-full items-start justify-between gap-3 rounded-sm px-1 py-3 text-start text-sm/relaxed wrap-anywhere hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
              <span>{t(`suggestions.${key}`)}</span><ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            </button></li>)}
          </ul>
        </section>
        <section aria-labelledby="consultation-coverage" className="min-w-0 rounded-lg border bg-muted/40 p-5">
          <div className="flex items-start gap-2"><ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <h2 id="consultation-coverage" className="atelier-display text-xl/snug">{t("coverage.title")}</h2></div>
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm/relaxed marker:text-primary">
            <li>{t("coverage.textiles")}</li><li>{t("coverage.safety")}</li>
          </ul>
          <p className="mt-3 text-sm/relaxed text-muted-foreground">{t("coverage.description")}</p>
        </section>
      </aside>
    </div>
  </div>;
}
