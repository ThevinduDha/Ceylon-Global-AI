"use client";

import { Copy, ExternalLink, Eye } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { ShareLink } from "@/components/shared/share-link";
import { ProductConfirm } from "@/features/products/product-confirm";
import { showcaseHref, type Portfolio } from "./portfolio-contract";
import { requestPortfolio, type PublicationOperation } from "./portfolio-request";

const action = "min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";

function usePublicationAction(onUpdate?: (draft: Portfolio) => void) {
  const router = useRouter();
  const t = useTranslations("Publication");
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [needsRead, setNeedsRead] = useState(false);

  async function run(operation?: PublicationOperation, body?: object) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await requestPortfolio(operation ? "POST" : "GET", body, operation);
      if ("draft" in result) {
        onUpdate?.(result.draft);
        setNeedsRead(false);
        setMessage(t(operation === "publish" ? "publishedNow" : operation === "unpublish" ? "unpublishedNow"
          : operation === "discovery" ? nextDiscoveryMessage(result.draft) : "statusChecked"));
        if (operation === "publish" || (!operation && !onUpdate)) router.replace("/portfolio");
        else router.refresh();
        return;
      }
      const destinations: Record<string, string> = {
        AUTH_REQUIRED: "/login", FORBIDDEN: "/login", PROFILE_REQUIRED: "/account", ONBOARDING_REQUIRED: "/onboarding",
      };
      if (destinations[result.error]) {
        router.replace(destinations[result.error]);
        return;
      }
      if (result.error === "SERVICE_UNAVAILABLE" || result.error === "PORTFOLIO_VERSION_CONFLICT") setNeedsRead(true);
      setError(result.error);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { run, busy, error, message, needsRead };
}

function nextDiscoveryMessage(draft: Portfolio) {
  return draft.publication?.discoverable ? "discoveryEnabled" : "discoveryDisabled";
}

function Feedback({ state }: { state: ReturnType<typeof usePublicationAction> }) {
  const t = useTranslations("Publication");
  return <>
    {state.error && <p role="alert" className="text-sm text-destructive">
      {t.has("errors." + state.error) ? t("errors." + state.error) : t("errors.SERVICE_UNAVAILABLE")}
    </p>}
    <p role="status" className="text-sm text-muted-foreground empty:hidden">{state.busy ? t("working") : state.message}</p>
  </>;
}

export function PublicationManagement({ saved, blocked, dirty, onUpdate }: {
  saved: Portfolio; blocked: boolean; dirty: boolean; onUpdate: (draft: Portfolio) => void;
}) {
  const t = useTranslations("Publication");
  const [confirm, setConfirm] = useState(false);
  const [confirmDiscovery, setConfirmDiscovery] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const [withdrawn, setWithdrawn] = useState(false);
  const published = saved.publication;
  const state = usePublicationAction((next) => {
    setWithdrawn(Boolean(published && !next.publication));
    setCopyStatus("");
    setCopyFallback("");
    onUpdate(next);
  });
  const href = published ? showcaseHref(published.slug) : undefined;

  async function copyLink() {
    if (!href) return;
    const link = new URL(href, window.location.origin).href;
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(link);
      setCopyFallback("");
      setCopyStatus(t("copied"));
    } catch {
      setCopyFallback(link);
      setCopyStatus(t("copyManual"));
    }
  }

  return <section aria-labelledby="publication-title" aria-busy={state.busy}
    className="workspace-panel grid gap-4 border-s-[3px] border-s-accent p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-center">
    <div className="min-w-0 space-y-1">
      <h2 id="publication-title" className="atelier-display text-2xl">{t("status")}</h2>
      <div className="text-sm">
        <p className="mb-1 inline-block rounded-md border bg-muted px-2.5 py-1 font-semibold text-foreground">
          {t(published ? "published" : withdrawn ? "unpublished" : "private")}
        </p>
        {published?.has_unpublished_changes && <span className="block font-medium text-warning">{t("changes")}</span>}
      </div>
      <p className="text-sm/relaxed text-muted-foreground">{t(dirty ? "saveFirst" : published ? "publishedHelp" : "privateHelp")}</p>
      {published && <p className="text-sm text-muted-foreground">{t(nextDiscoveryMessage(saved))}</p>}
      <Feedback state={state} />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">{copyStatus}</p>
      {href && copyFallback && <input aria-label={t("publicLink")} readOnly value={copyFallback} onFocus={(event) => event.currentTarget.select()}
        className="min-h-11 w-full rounded-md border border-input bg-background p-2 text-sm" />}
    </div>
    <div className="flex flex-wrap gap-2 xl:justify-end [&>*]:max-w-full [&>*]:whitespace-normal">
      {!state.needsRead && !state.busy && !blocked && (!published || published.has_unpublished_changes) &&
        <Link href="/portfolio/preview" prefetch={false} className={buttonVariants({ className: action })}>
          <Eye aria-hidden="true" />{t(published ? "reviewUpdate" : "review")}
        </Link>}
      {href && !state.needsRead && !state.busy && <>
        <Button type="button" variant="outline" className={action} disabled={blocked}
          onClick={() => published?.discoverable
            ? void state.run("discovery", { expected_revision: saved.revision, discoverable: false })
            : setConfirmDiscovery(true)}>
          {t(published?.discoverable ? "stopDiscovery" : "startDiscovery")}
        </Button>
        <a href={href} className={buttonVariants({ variant: "outline", className: action })}>
          <ExternalLink aria-hidden="true" />{t("view")}
        </a>
        <Button type="button" variant="outline" className={action} onClick={() => void copyLink()}>
          <Copy aria-hidden="true" />{t("copy")}
        </Button>
        <ShareLink key={href} href={href} kind="showcase" />
        <Button type="button" variant="ghost" className={action + " text-destructive"} disabled={blocked} onClick={() => setConfirm(true)}>
          {t("unpublish")}
        </Button>
      </>}
      {state.needsRead && <Button type="button" variant="outline" className={action} disabled={state.busy || blocked}
        onClick={() => void state.run()}>{t("checkStatus")}</Button>}
    </div>
    <ProductConfirm open={confirm} onClose={() => setConfirm(false)} destructive
      title={t("unpublish")} description={t("unpublishConfirm")} label={t("unpublish")}
      onConfirm={() => { if (!blocked) void state.run("unpublish", { expected_revision: saved.revision }); }} />
    <ProductConfirm open={confirmDiscovery} onClose={() => setConfirmDiscovery(false)}
      title={t("startDiscovery")} description={t("discoveryConfirm")} label={t("startDiscovery")}
      onConfirm={() => { if (!blocked) void state.run("discovery", { expected_revision: saved.revision, discoverable: true }); }} />
  </section>;
}

export function PublicationApproval({ revision, token, updating }: {
  revision: number; token: string; updating: boolean;
}) {
  const t = useTranslations("Publication");
  const router = useRouter();
  const state = usePublicationAction();
  const [reloading, startRefresh] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const freshPreview = ["PREVIEW_STALE", "PORTFOLIO_NOT_READY"].includes(state.error);
  return <section aria-labelledby="approval-title" aria-busy={state.busy || reloading}
    className="flex flex-wrap items-center justify-between gap-4 border-s-2 border-accent bg-card px-4 py-4">
    <div className="max-w-prose space-y-1">
      <h2 id="approval-title" className="atelier-display text-2xl">{t("approval")}</h2>
      <p className="text-sm/relaxed text-muted-foreground">{t("publicFields")}</p>
      <Feedback state={state} />
    </div>
    {state.needsRead ? <Button variant="outline" className={action} disabled={state.busy} onClick={() => void state.run()}>{t("checkStatus")}</Button>
      : freshPreview ? <Button variant="outline" className={action} disabled={reloading}
        onClick={() => startRefresh(() => router.refresh())}>{t("refreshPreview")}</Button>
      : <Button type="button" className={action} disabled={state.busy} onClick={() => setConfirm(true)}>{t(updating ? "publishUpdate" : "approve")}</Button>}
    <ProductConfirm open={confirm} onClose={() => setConfirm(false)}
      title={t(updating ? "publishUpdate" : "approve")} description={t("publishConfirm")}
      label={t(updating ? "publishUpdate" : "approve")}
      onConfirm={() => void state.run("publish", { expected_revision: revision, approval_token: token })} />
  </section>;
}
