"use client";

import { ArrowUpRight, BookOpen, CircleHelp, ClipboardList, FileSearch, LoaderCircle } from "lucide-react";
import { createTranslator, useTranslations } from "next-intl";
import Link from "next/link";
import type { RefObject } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";

import { predefinedPresentation, problemPresentation } from "./presentation";
import type { ConsultationResult } from "./use-consultation";
import "@/features/workspace/intelligence.css";

export type ResultMessages = Record<Locale, { ExportConsultant: Pick<typeof import("@/i18n/messages/en.json").ExportConsultant, "result" | "clarifications"> }>;

export function ConsultationResultPanel({ result, messages, heading, review, reviewDestination, retry }: {
  result: ConsultationResult; messages: ResultMessages; heading: RefObject<HTMLHeadingElement | null>;
  review?: () => void; reviewDestination?: () => void; retry?: () => void;
}) {
  const t = useTranslations("ExportConsultant");
  const problem = result.kind === "error" ? problemPresentation(result.code) : null;
  const given = result.kind === "predefined" ? result.response : null;
  const generated = result.kind === "generated" ? result.response : null;
  const language = given?.language ?? generated?.language ?? (result.kind === "error" ? result.language : undefined);
  const localized = language ? createTranslator({ locale: language, messages: messages[language], namespace: "ExportConsultant" }) : t;
  const key = result.kind === "predefined" ? predefinedPresentation(result.response.message_code)
    : result.kind === "error" ? problem?.key ?? "malformed" : result.kind;
  const Icon = result.kind === "pending" ? LoaderCircle : key === "clarification" ? CircleHelp : key === "initial" ? ClipboardList : FileSearch;
  const needsDestination = given?.clarification.some((code) => code === "TARGET_JURISDICTION_REQUIRED" || code === "CONFIRM_TARGET_JURISDICTION");
  return <section aria-labelledby="consultation-result" className="workspace-panel intelligence-panel intelligence-context">
    <div className="flex items-center gap-2 rounded-t-md border-b bg-secondary px-4 py-3 text-sm font-semibold text-secondary-foreground sm:px-5">
      <Icon aria-hidden="true" className={result.kind === "pending" ? "size-4 shrink-0 motion-spinner" : "size-4 shrink-0"} />
      {t("result.label")}
    </div>
    {"question" in result && <div className="ms-auto mt-4 me-4 w-fit max-w-[calc(100%-2rem)] rounded-md bg-secondary px-4 py-3 text-secondary-foreground sm:me-5">
      <p className="text-xs font-semibold text-muted-foreground">{t("result.question")}</p>
      <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm/relaxed wrap-anywhere" dir="auto">{result.question}</p>
    </div>}
    <div lang={language} className="space-y-3 p-4 sm:p-5">
      <div role="status" aria-atomic="true">
        {(generated || given) && <p className="mb-2 w-fit rounded-sm border bg-field px-2 py-1 text-xs font-semibold text-muted-foreground">
          {localized(generated ? generated.mode === "hosted_generation" ? "result.hostedMode" : "result.localMode" : "result.predefinedMode")}
        </p>}
        <h2 ref={heading} id="consultation-result" tabIndex={-1}
          className="rounded-sm text-lg/snug font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          {localized(`result.${key}.title`)}
        </h2>
        <p className="mt-1 max-w-prose text-sm/relaxed text-muted-foreground">{localized(`result.${key}.body`)}</p>
      </div>
      {generated && <>
        <p className="max-w-prose rounded-e-md border-s-2 border-accent bg-field px-4 py-3 text-base/relaxed wrap-anywhere">{generated.claims[0].text}</p>
        <div className="space-y-1 rounded-md border bg-secondary p-3 text-sm/relaxed text-secondary-foreground">
          <h3 className="flex items-center gap-2 font-semibold"><BookOpen size={16} aria-hidden="true" />{localized("result.sources")}</h3>
          <a className="break-words text-primary underline" href={generated.citations[0].url}>
            {localized("result.article1Citation")} · {generated.citations[0].edition}
          </a>
          <p className="text-muted-foreground">{localized("result.europeanUnion")} · <a className="underline" href={generated.citations[0].license_url}>CC BY 4.0</a></p>
        </div>
      </>}
      {!!given?.clarification.length && <ul className="list-disc space-y-1 rounded-md bg-field py-2 ps-7 pe-3 text-sm/relaxed marker:text-primary">
        {given.clarification.map((code) => <li key={code}>{localized(`clarifications.${code}`)}</li>)}
      </ul>}
      {given && given.retrieval.mode !== "none" && <dl className="space-y-2 border-y py-3 text-sm/relaxed">
        <div><dt className="font-semibold">{localized("result.evidence")}</dt><dd className="text-muted-foreground">{localized(`result.retrievalMode.${given.retrieval.mode}`)}</dd></div>
        <div><dt className="font-semibold">{localized("result.sources")}</dt><dd className="text-muted-foreground">{localized("result.referencesWithheld")}</dd></div>
      </dl>}
      {needsDestination && reviewDestination && <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={reviewDestination}>{localized("result.chooseDestination")}</Button>}
      {review && (key === "clarification" || key === "insufficient") && <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={review}>{localized("result.revise")}</Button>}
      {retry && problem && "retry" in problem && <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={retry}>{t("result.retry")}</Button>}
      {problem && "href" in problem && <Link href={problem.href} className={buttonVariants({ variant: "outline", className: "min-h-11 whitespace-normal" })}>
        {t("result.continue")} <ArrowUpRight aria-hidden="true" />
      </Link>}
    </div>
  </section>;
}
