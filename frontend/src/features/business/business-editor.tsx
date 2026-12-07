"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { BusinessFields } from "./business-fields";
import { businessSettingsResult, type BusinessReplacement, type BusinessSettings, type BusinessSettingsResult } from "./business-settings-contract";
import { businessInputSchema, matchesBusinessInput, type BusinessFormValues, type BusinessInput } from "./onboarding-contract";

const endpoint = "/settings/business/update";
type Failure = Extract<BusinessSettingsResult, { status: "error" }>;
const unavailable = { status: "error", code: "SERVICE_UNAVAILABLE" } as const;

async function request(replacement?: BusinessReplacement): Promise<BusinessSettingsResult> {
  try {
    const response = await fetch(endpoint, {
      method: replacement ? "PUT" : "GET",
      headers: replacement ? { "Content-Type": "application/json" } : undefined,
      body: replacement ? JSON.stringify(replacement) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const decoded = businessSettingsResult.safeParse(await response.json());
    if (decoded.success && response.ok === (decoded.data.status === "saved")) return decoded.data;
  } catch {
    // Browser transport can fail after a write reaches the server.
  }
  return { ...unavailable, uncertain: !!replacement };
}

async function reconcile(replacement: BusinessReplacement): Promise<BusinessSettingsResult> {
  const latest = await request();
  if (latest.status === "saved") {
    if (latest.current.revision >= replacement.expected_revision &&
        matchesBusinessInput(latest.current.business, replacement.business)) return latest;
    if (latest.current.revision > replacement.expected_revision) {
      return { status: "error", code: "BUSINESS_VERSION_CONFLICT" };
    }
  } else if (latest.code !== "SERVICE_UNAVAILABLE") {
    return latest;
  }
  return { ...unavailable, uncertain: true };
}

export function BusinessEditor({ initial }: { initial: BusinessSettings }) {
  const t = useTranslations("Settings");
  const labels = useTranslations("Onboarding");
  const router = useRouter();
  const [current, setCurrent] = useState(initial);
  const [result, setResult] = useState<Failure | "saved" | "loaded">();
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "reload">();
  const inflight = useRef(false);
  const lastAttempt = useRef<BusinessReplacement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const form = useForm<BusinessFormValues, unknown, BusinessInput>({
    resolver: zodResolver(businessInputSchema),
    defaultValues: initial.business,
  });
  const { control, handleSubmit, reset, formState: { isDirty } } = form;
  const draft = businessInputSchema.safeParse(useWatch({ control }));
  const changed = isDirty && (!draft.success || !matchesBusinessInput(current.business, draft.data));
  const error = typeof result === "object" ? result : undefined;
  const blocked = stale || (error && error.code !== "VALIDATION_ERROR" && error.code !== "SERVICE_UNAVAILABLE");
  const uncertain = error?.uncertain === true;

  useEffect(() => {
    if (result || confirm) feedback.current?.focus();
  }, [result, confirm]);

  useEffect(() => {
    if (!changed && !pending) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed, pending]);

  async function run(operation: () => Promise<BusinessSettingsResult>, success: "saved" | "loaded") {
    if (inflight.current) return;
    inflight.current = true;
    setPending(true);
    setConfirm(undefined);
    const next = await operation();
    if (next.status === "saved") {
      lastAttempt.current = null;
      setStale(false);
      setCurrent(next.current);
      reset(next.current.business);
      setResult(success);
      router.refresh();
    } else {
      if (next.code === "BUSINESS_VERSION_CONFLICT") setStale(true);
      setResult(next);
    }
    inflight.current = false;
    setPending(false);
  }

  async function save(business: BusinessInput) {
    if (inflight.current || blocked || uncertain || !changed) return;
    const replacement = { business, expected_revision: current.revision };
    lastAttempt.current = replacement;
    await attemptSave(replacement);
  }

  async function attemptSave(replacement: BusinessReplacement) {
    await run(async () => {
      const response = await request(replacement);
      return response.status === "error" && response.uncertain ? reconcile(replacement) : response;
    }, "saved");
  }

  function checkSaved() {
    const attempt = lastAttempt.current;
    if (attempt) void run(() => reconcile(attempt), "saved");
  }

  function cancel() {
    if (changed) setConfirm("cancel");
    else router.push("/settings");
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(save)(event)} aria-busy={pending} className="max-w-5xl space-y-5">
      {result && (
        <div ref={confirm ? undefined : feedback} tabIndex={-1} role={error ? "alert" : "status"}
          className={error ? "rounded-lg border border-destructive/30 bg-destructive-soft p-4 text-destructive" : "rounded-lg border bg-secondary p-4 text-secondary-foreground"}>
          <p className="font-medium">{error ? t(`errors.${error.code}`) : t(result === "saved" ? "saved" : "latestLoaded")}</p>
          {uncertain && <p className="mt-1 text-sm">{t("uncertain")}</p>}
          {error && (blocked || uncertain) && (
            <div className="mt-3 flex min-w-0 flex-wrap gap-2">
              {uncertain && <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={pending} onClick={checkSaved}>{t("checkSaved")}</Button>}
              {uncertain && <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={pending || stale}
                onClick={() => { if (lastAttempt.current) void attemptSave(lastAttempt.current); }}>{t("retrySave")}</Button>}
              <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={pending} onClick={() => setConfirm("reload")}>{t("loadLatest")}</Button>
            </div>
          )}
        </div>
      )}
      {confirm && (
        <div ref={feedback} tabIndex={-1} className="space-y-3 rounded-lg border bg-card p-4">
          <p>{t(confirm === "reload" ? "confirmReload" : "confirmCancel")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => setConfirm(undefined)}>{t("keepEditing")}</Button>
            <Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => confirm === "reload" ? void run(() => request(), "loaded") : router.push("/settings")}>
              {t(confirm === "reload" ? "replaceDraft" : "discard")}
            </Button>
          </div>
        </div>
      )}
      <fieldset disabled={pending || uncertain} className="min-w-0 space-y-5">
        {(["essentials", "experience"] as const).map((section) => (
          <section key={section} aria-labelledby={`edit-${section}`} className="min-w-0 space-y-4 rounded-xl border border-s-2 border-s-accent bg-card p-4 sm:p-6">
            <h2 id={`edit-${section}`} className="text-lg font-semibold">{labels(section)}</h2>
            <BusinessFields section={section} form={form} />
          </section>
        ))}
      </fieldset>
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">{t(changed ? "unsaved" : "noChanges")}</p>
        <div className="flex min-w-0 max-w-full flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={pending} onClick={cancel}>{t("cancel")}</Button>
          <Button type="submit" className="h-auto min-h-11 max-w-full whitespace-normal" loading={pending} disabled={!changed || !!blocked || uncertain || !!confirm}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </footer>
    </form>
  );
}
