"use client";

import { ArrowUpRight, History } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { ProductConfirm } from "@/features/products/product-confirm";

import { historyDetail, historyPage, type HistoryDetail, type HistoryPage } from "./history-contract";
import { ConsultationResultPanel, type ResultMessages } from "./result";
import "@/features/workspace/intelligence.css";

const endpoint = "/api/export-consultant/history";

type Load<T> = { kind: "loading" | "error" | "missing" } | { kind: "ready"; data: T };

function readHistory(path: string, signal: AbortSignal) {
  return fetch(endpoint + path, { cache: "no-store", credentials: "same-origin", redirect: "error", signal });
}

export function ConsultationHistory({ messages }: { messages: ResultMessages }) {
  const t = useTranslations("ExportConsultant");
  const format = useFormatter();
  const [cursor, setCursor] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Load<HistoryPage>>({ kind: "loading" });
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Load<HistoryDetail>>({ kind: "loading" });
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<"deleted" | "deleteError" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const deletion = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await readHistory(cursor ? "?before=" + cursor : "", controller.signal);
        if (!response.ok) throw new Error();
        const data = historyPage.parse(await response.json());
        if (!controller.signal.aborted) setPage({ kind: "ready", data });
      } catch {
        if (!controller.signal.aborted) setPage({ kind: "error" });
      }
    })();
    return () => controller.abort();
  }, [cursor, revision]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await readHistory("/" + selected, controller.signal);
        if (response.status === 404) {
          if (!controller.signal.aborted) setDetail({ kind: "missing" });
          return;
        }
        if (!response.ok) throw new Error();
        const data = historyDetail.parse(await response.json());
        if (data.item.id !== selected) throw new Error();
        if (!controller.signal.aborted) setDetail({ kind: "ready", data });
      } catch {
        if (!controller.signal.aborted) setDetail({ kind: "error" });
      }
    })();
    return () => controller.abort();
  }, [selected, revision]);

  useEffect(() => {
    function recheck(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", recheck);
    return () => window.removeEventListener("pageshow", recheck);
  }, []);

  function changePage(before: string | null) {
    setPage({ kind: "loading" });
    setSelected(null);
    setCursor(before);
    setRevision((value) => value + 1);
  }

  async function remove() {
    if (!selected || deletion.current) return;
    deletion.current = true;
    setDeleting(true);
    setFeedback(null);
    try {
      const response = await fetch(endpoint + "/" + selected, {
        method: "DELETE", cache: "no-store", credentials: "same-origin", redirect: "error",
      });
      if (response.status !== 204) throw new Error();
      setFeedback("deleted");
      changePage(null);
      heading.current?.focus();
    } catch {
      setFeedback("deleteError");
    } finally {
      deletion.current = false;
      setDeleting(false);
    }
  }

  const answer = detail.kind === "ready" ? detail.data.response : null;
  return <div className="space-y-5">
    <header className="workspace-heading intelligence-heading space-y-3">
      <div className="flex items-center gap-3">
        <span className="intelligence-heading-icon"><History size={20} aria-hidden="true" /></span>
        <h1 ref={heading} tabIndex={-1} className="workspace-title min-w-0">{t("history.title")}</h1>
      </div>
      <Link prefetch={false} href="/export-consultant" className={buttonVariants({ variant: "outline", className: "intelligence-header-action min-h-11 whitespace-normal" })}>
        {t("history.back")}
      </Link>
    </header>
    {feedback && <p role={feedback === "deleted" ? "status" : "alert"}>{t(`history.${feedback}`)}</p>}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="workspace-panel intelligence-panel intelligence-context min-w-0 space-y-3 p-4 sm:p-5" aria-labelledby="recent-consultations">
        <h2 id="recent-consultations" className="font-semibold">{t("history.recent")}</h2>
        {page.kind === "loading" && <p role="status">{t("history.loading")}</p>}
        {page.kind === "error" && <>
          <p role="alert">{t("history.error")}</p>
          <Button variant="outline" onClick={() => changePage(cursor)}>{t("result.retry")}</Button>
        </>}
        {page.kind === "ready" && <>
          {page.data.items.length === 0 ? <div className="space-y-3 rounded-md border bg-field p-4">
            <p>{t("history.empty")}</p>
            <Link href="/export-consultant" prefetch={false} className={buttonVariants({ variant: "outline" })}>
              {t("title")}<ArrowUpRight aria-hidden="true" />
            </Link>
          </div> : <ul className="space-y-2">
            {page.data.items.map((item) => <li key={item.id}>
              <button type="button" aria-pressed={item.id === selected} disabled={deleting}
                className="motion-control min-h-11 w-full rounded-md border border-border bg-field px-3 py-3 text-start text-sm/relaxed aria-pressed:border-ring aria-pressed:bg-secondary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => {
                  if (item.id === selected) return;
                  setFeedback(null);
                  setDetail({ kind: "loading" });
                  setSelected(item.id);
                }}>
                <span className="block font-medium">{t(`history.outcomes.${item.status}`)}</span>
                <span className="block text-muted-foreground">{t("history.item", {
                  date: format.dateTime(new Date(item.created_at), { dateStyle: "medium", timeStyle: "short" }),
                  language: t(`context.languages.${item.language}`),
                })}</span>
              </button>
            </li>)}
          </ul>}
          {(cursor || page.data.next_cursor) && <div className="flex flex-wrap gap-2">
            {cursor && <Button variant="outline" disabled={deleting} onClick={() => changePage(null)}>{t("history.latest")}</Button>}
            {page.data.next_cursor && <Button variant="outline" disabled={deleting}
              onClick={() => changePage(page.data.next_cursor)}>{t("history.older")}</Button>}
          </div>}
        </>}
      </section>
      {selected && <div className="min-w-0 space-y-3">
        {detail.kind === "loading" && <p role="status">{t("history.loading")}</p>}
        {detail.kind === "missing" && <p role="status">{t("history.expired")}</p>}
        {detail.kind === "error" && <p role="alert">{t("history.error")}</p>}
        {detail.kind === "ready" && <>
          {answer ? <ConsultationResultPanel messages={messages} heading={resultHeading}
            result={answer.mode === "local_generation" ? { kind: "generated", response: answer } : { kind: "predefined", response: answer }} />
            : <p role="status" className="workspace-panel p-4">{t("history.evidenceUnavailable")}</p>}
          <div className="workspace-panel intelligence-panel flex flex-wrap items-center justify-between gap-3 p-3">
            <p className="text-sm/relaxed text-muted-foreground">{t("history.expiresOn", {
              date: format.dateTime(new Date(detail.data.item.expires_at), { dateStyle: "medium", timeStyle: "short" }),
            })}</p>
            <Button variant="destructive" disabled={deleting} onClick={() => setConfirm(true)}>
              {t("history.delete")}
            </Button>
          </div>
        </>}
      </div>}
    </div>
    <ProductConfirm open={confirm} onClose={() => setConfirm(false)} onConfirm={() => void remove()}
      title={t("history.confirmTitle")} description={t("history.confirmBody")} label={t("history.delete")} destructive />
  </div>;
}
